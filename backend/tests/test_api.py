"""End-to-end API flow: register -> field -> crop -> water -> irrigation -> reminder -> IVR -> family."""
from __future__ import annotations

import asyncio
import os
import tempfile
from datetime import timedelta

_db = os.path.join(tempfile.mkdtemp(), "test.db")
os.environ["DATABASE_URL"] = f"sqlite:///{_db}"
os.environ["SCHEDULER_ENABLED"] = "false"
os.environ["IVR_PROVIDER"] = "mock"

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.database import SessionLocal, utcnow  # noqa: E402
from app.main import app  # noqa: E402
from app.models import IrrigationSession  # noqa: E402
from app import agronomy  # noqa: E402
from app.services import scheduler, water_engine, weather_service  # noqa: E402


@pytest.fixture(scope="module")
def client():
    async def no_weather(lat, lng):  # keep tests offline and deterministic
        return None
    weather_service.get_forecast = no_weather
    with TestClient(app) as c:
        yield c


@pytest.fixture(scope="module")
def auth(client):
    r = client.post("/api/auth/register", json={
        "name": "R. Gokul", "phone": "9876543210", "pin": "1234", "district": "Erode", "village": "Perundurai",
        "language": "ta", "lat": 11.34, "lng": 77.72,
        "family": [{"name": "Grandfather", "relation": "grandfather", "phone": "9000000001", "channel": "ivr"},
                   {"name": "Son", "relation": "son", "phone": "9000000002", "channel": "app", "language": "en"}],
    })
    assert r.status_code == 201, r.text
    return {"Authorization": f"Bearer {r.json()['token']}"}


def test_duplicate_register_and_login(client, auth):
    r = client.post("/api/auth/register", json={"name": "X Y", "phone": "9876543210", "pin": "1111"})
    assert r.status_code == 409
    assert client.post("/api/auth/login", json={"phone": "9876543210", "pin": "0000"}).status_code == 401
    assert client.post("/api/auth/login", json={"phone": "9876543210", "pin": "1234"}).status_code == 200
    assert client.get("/api/user/profile", headers=auth).json()["district"] == "Erode"


def test_reference_data(client):
    crops = client.get("/api/crops").json()
    assert {"paddy", "banana", "groundnut", "sugarcane"} <= {c["id"] for c in crops}
    assert client.get("/api/crops/paddy/stages").json()[1]["id"] == "seedling"
    assert client.get("/api/crops/nope").status_code == 404


def test_full_flow(client, auth):
    boundary = {"type": "Polygon", "coordinates": [[[77.72, 11.34], [77.721, 11.34], [77.721, 11.341],
                                                     [77.72, 11.341], [77.72, 11.34]]]}
    r = client.post("/api/fields", headers=auth, json={
        "name": "North Field", "area_acres": 2.5, "soil_id": "clay", "boundary": boundary,
        "lat": 11.3405, "lng": 77.7205, "pump_lpm": 400})
    assert r.status_code == 201, r.text
    field_id = r.json()["id"]

    # Water calc before a crop exists -> clear error
    assert client.post("/api/water/calculate", headers=auth, json={"field_id": field_id}).status_code == 409

    r = client.post(f"/api/fields/{field_id}/crop", headers=auth,
                    json={"crop_id": "paddy", "stage_id": "vegetative", "method_id": "normal"})
    assert r.json()["crop"]["crop_id"] == "paddy"

    rec = client.post("/api/water/calculate", headers=auth, json={"field_id": field_id}).json()
    assert rec["decision"] == "IRRIGATE" and rec["water_litres"] > 0 and rec["duration_minutes"] > 0
    assert rec["weather_source"] == "unavailable"

    # The spec's example request shape also works
    r = client.post("/api/water/calculate", headers=auth, json={
        "crop_id": "groundnut", "growth_stage": "flowering", "soil_type": "red_sandy_loam",
        "irrigation_type": "drip", "area_acres": 1})
    assert r.status_code == 200 and r.json()["interval_days"] == 1

    assert client.post("/api/irrigation/schedule", headers=auth, json={"field_id": field_id}).status_code == 201

    s = client.post("/api/irrigation/start", headers=auth,
                    json={"field_id": field_id, "planned_minutes": 45, "estimated_litres": 18000}).json()
    assert s["status"] == "running"
    assert client.post("/api/irrigation/start", headers=auth,
                       json={"field_id": field_id, "planned_minutes": 45}).status_code == 409

    # Time passes: push planned end into the past, run one scheduler tick
    db = SessionLocal()
    row = db.get(IrrigationSession, s["id"])
    row.planned_end = utcnow() - timedelta(minutes=1)
    db.commit()
    db.close()
    asyncio.run(scheduler.tick())

    calls = client.get("/api/ivr/history", headers=auth).json()
    assert sorted(c["phone"] for c in calls) == ["9000000001", "9876543210"]  # grandfather + registered farmer
    calls = [c for c in calls if c["phone"] == "9000000001"]
    assert calls[0]["call_status"] == "ringing"
    assert "மோட்டாரை" in calls[0]["script"]

    # Grandfather presses 2 (extend), then 1 (motor off)
    r = client.post("/api/ivr/webhook", json={"call_id": calls[0]["id"], "digit": "2"}).json()
    assert r["action"] == "extended"
    r = client.post("/api/ivr/webhook", json={"call_id": calls[0]["id"], "digit": "1"}).json()
    assert r["action"] == "motor_off_confirmed"

    hist = client.get("/api/irrigation/history", headers=auth).json()
    assert hist[0]["status"] == "completed" and hist[0]["completed_via"] == "ivr"

    feed = client.get("/api/family/feed", headers=auth).json()
    kinds = [n["kind"] for n in feed["notifications"]]
    assert "irrigation_completed" in kinds and "motor_off_reminder" in kinds
    assert feed["running"] == []


def test_offline_sync_roundtrip(client, auth):
    snap = {
        "fields": [{"client_id": "f-local-1", "name": "Banana plot", "area_acres": 1.2, "soil_id": "red_sandy_loam",
                    "crop": {"crop_id": "banana", "planting_date": "2026-06-01", "method_id": "drip"}}],
        "family": [{"client_id": "m1", "name": "Son", "phone": "9000000002", "channel": "app"}],
        "sessions": [{"client_id": "s1", "field_client_id": "f-local-1", "status": "completed",
                      "started_at": "2026-11-30T00:30:00Z", "planned_end": "2026-11-30T01:15:00Z",
                      "ended_at": "2026-11-30T01:16:00Z", "planned_minutes": 45, "completed_via": "app"}],
    }
    r = client.post("/api/sync", headers=auth, json=snap)
    assert r.status_code == 200, r.text
    out = r.json()
    banana = next(f for f in out["fields"] if f["client_id"] == "f-local-1")
    assert banana["crop"]["stage_id"] in {s["id"] for s in agronomy.crop("banana")["stages"]}
    assert any(s["client_id"] == "s1" and s["field_client_id"] == "f-local-1" for s in out["sessions"])
    # idempotent
    again = client.post("/api/sync", headers=auth, json=snap).json()
    assert len(again["fields"]) == len(out["fields"])


def test_engine_weather_rules():
    base = dict(crop_id="groundnut", stage_id="flowering", soil_id="red_sandy_loam", method_id="furrow",
                area_acres=1, et0_mm=5)
    dry = water_engine.calculate(**base, forecast=[{"rain_mm": 0, "rain_prob": 10}] * 3)
    assert dry["decision"] == "IRRIGATE"
    heavy = water_engine.calculate(**base, forecast=[{"rain_mm": 40, "rain_prob": 90}])
    assert heavy["decision"] == "SKIP" and heavy["water_litres"] == 0
    showers = [{"rain_mm": 22, "rain_prob": 80}, {"rain_mm": 12, "rain_prob": 70}]
    # Critical stage (flowering): do not risk stress waiting for rain -> reduce the dose instead
    assert water_engine.calculate(**base, forecast=showers)["decision"] == "REDUCE"
    # Non-critical stage: rain covers more than half the need -> postpone
    later = water_engine.calculate(**{**base, "stage_id": "maturation"}, forecast=showers)
    assert later["decision"] == "POSTPONE" and later["water_litres"] == 0
    unlikely = water_engine.calculate(**base, forecast=[{"rain_mm": 20, "rain_prob": 20}])
    assert unlikely["decision"] == "IRRIGATE"
    harvest = water_engine.calculate(crop_id="paddy", stage_id="harvest", soil_id="clay", method_id="normal",
                                     area_acres=1)
    assert harvest["decision"] == "SKIP" and harvest["reason"] == "drain_before_harvest"
    with pytest.raises(ValueError):
        water_engine.calculate(**{**base, "area_acres": 0})


def test_old_stage_ids_still_sync(client, auth):
    """Phones that saved a stage before the stages were standardised must keep syncing."""
    snap = {"fields": [{"client_id": "f-old-stage", "name": "Old", "area_acres": 1, "soil_id": "clay",
                        "crop": {"crop_id": "groundnut", "stage_id": "pegging", "method_id": "drip"}}]}
    r = client.post("/api/sync", headers=auth, json=snap)
    assert r.status_code == 200, r.text
    f = next(x for x in r.json()["fields"] if x["client_id"] == "f-old-stage")
    assert f["crop"]["stage_id"] == "flowering"
