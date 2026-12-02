"""Timer-end and motor-off alerts: app notification, SMS and voice call (mock providers, no real messages)."""
from __future__ import annotations

import asyncio
import os
import tempfile
from datetime import timedelta

os.environ.setdefault("DATABASE_URL", f"sqlite:///{os.path.join(tempfile.mkdtemp(), 'alerts.db')}")
os.environ["SCHEDULER_ENABLED"] = "false"
os.environ["IVR_PROVIDER"] = "mock"
os.environ["SMS_PROVIDER"] = "mock"

import httpx  # noqa: E402
import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.config import settings  # noqa: E402
from app.database import SessionLocal, utcnow  # noqa: E402
from app.main import app  # noqa: E402
from app.models import IrrigationSession, SmsMessage  # noqa: E402
from app.services import scheduler, sms_service, weather_service  # noqa: E402


@pytest.fixture(scope="module")
def client():
    async def no_weather(lat, lng):
        return None
    weather_service.get_forecast = no_weather
    settings.ivr_provider = settings.sms_provider = "mock"
    with TestClient(app) as c:
        yield c


def _sms(session_id):
    db = SessionLocal()
    try:
        return [(m.phone, m.kind, m.status) for m in db.query(SmsMessage).filter_by(session_id=session_id).order_by(SmsMessage.id)]
    finally:
        db.close()


def test_alerts_on_timer_end_and_motor_off(client):
    r = client.post("/api/auth/register", json={
        "name": "Selvi", "phone": "9840066666", "pin": "2468", "reminder_channel": "sms", "language": "ta",
        "family": [{"name": "Son", "phone": "9000000011", "channel": "sms", "language": "en"},
                   {"name": "Grandfather", "phone": "9000000012", "channel": "ivr", "language": "ta"},
                   {"name": "Daughter", "phone": "9000000013", "channel": "app", "language": "en"}]})
    h = {"Authorization": f"Bearer {r.json()['token']}"}
    fid = client.post("/api/fields", headers=h, json={"name": "East Field", "area_acres": 1, "soil_id": "clay"}).json()["id"]
    client.post(f"/api/fields/{fid}/crop", headers=h, json={"crop_id": "paddy", "stage_id": "vegetative"})

    # Start -> SMS-family member is told
    sid = client.post("/api/irrigation/start", headers=h, json={"field_id": fid, "planned_minutes": 30}).json()["id"]
    assert _sms(sid) == [("9000000011", "irrigation_started", "queued")]

    # Timer ends -> farmer (SMS) + son (SMS) get "switch off", grandfather gets a voice call
    db = SessionLocal()
    db.get(IrrigationSession, sid).planned_end = utcnow() - timedelta(minutes=1)
    db.commit()
    db.close()
    asyncio.run(scheduler.tick())
    sent = _sms(sid)
    assert ("9840066666", "motor_off_reminder", "sent") in sent and ("9000000011", "motor_off_reminder", "sent") in sent
    assert all(st == "sent" for _, _, st in sent)
    calls = client.get("/api/ivr/history", headers=h).json()
    assert sorted(c["phone"] for c in calls if c["session_id"] == sid) == ["9000000012", "9840066666"]  # family + registered farmer

    # Farmer switches the motor off in the app -> SMS family get an SMS, voice-call family get a short call
    client.post("/api/irrigation/complete", headers=h, json={"session_id": sid})
    asyncio.run(scheduler.tick())
    done = [(p, k) for p, k, st in _sms(sid) if k == "irrigation_completed"]
    assert done == [("9000000011", "irrigation_completed")]
    calls = client.get("/api/ivr/history", headers=h).json()
    confirm = [c for c in calls if c["session_id"] == sid and c["purpose"] == "motor_off_confirm"]
    assert [c["phone"] for c in confirm] == ["9000000012"] and confirm[0]["call_status"] == "ringing"

    # Tamil text for the Tamil-speaking farmer
    db = SessionLocal()
    body = db.query(SmsMessage).filter_by(session_id=sid, phone="9840066666").first().body
    db.close()
    assert "மோட்டாரை" in body and "East Field" in body

    # History + test SMS endpoints
    assert len(client.get("/api/sms/history", headers=h).json()) >= 4
    assert client.post("/api/sms/test", headers=h, json={"phone": "9000000011", "language": "en"}).json()["status"] == "sent"


def test_twilio_sms_request(monkeypatch):
    monkeypatch.setattr(settings, "sms_provider", "twilio")
    monkeypatch.setattr(settings, "twilio_account_sid", "ACtest")
    monkeypatch.setattr(settings, "twilio_auth_token", "tok")
    monkeypatch.setattr(settings, "twilio_from_number", "+15550001111")
    seen = {}

    def handler(req):
        seen["url"] = str(req.url)
        seen["body"] = dict(httpx.QueryParams(req.content.decode()))
        return httpx.Response(201, json={"sid": "SM1"})
    real = httpx.AsyncClient
    monkeypatch.setattr(sms_service.httpx, "AsyncClient", lambda *a, **kw: real(*a, transport=httpx.MockTransport(handler), **kw))
    msg = type("M", (), {"phone": "9876543210", "body": "hello"})()
    assert asyncio.run(sms_service._twilio_send(msg)) == "SM1"
    assert seen["url"].endswith("/Messages.json") and seen["body"]["To"] == "+919876543210" and seen["body"]["Body"] == "hello"


def test_device_notifications_skip_own_phone(client):
    r = client.post("/api/auth/register", json={"name": "Kumar", "phone": "9840077777", "pin": "2468", "language": "ta"})
    tok = r.json()["token"]
    a = {"Authorization": f"Bearer {tok}", "X-Device-Id": "phone-A"}
    b = {"Authorization": f"Bearer {tok}", "X-Device-Id": "phone-B"}
    start = client.get("/api/notifications/latest-id", headers=a).json()["id"]
    fid = client.post("/api/fields", headers=a, json={"name": "Thottam", "area_acres": 1, "soil_id": "clay"}).json()["id"]
    sid = client.post("/api/irrigation/start", headers=a, json={"field_id": fid, "planned_minutes": 20}).json()["id"]
    client.post("/api/irrigation/complete", headers=a, json={"session_id": sid})
    # phone A did it -> nothing new for A; phone B (e.g. the son's phone) gets both, in Tamil
    assert client.get(f"/api/notifications?after={start}", headers=a).json() == []
    got = client.get(f"/api/notifications?after={start}", headers=b).json()
    assert [n["kind"] for n in got] == ["irrigation_completed", "irrigation_started"]
    assert "பாசனம்" in got[0]["title"] and "Thottam" in got[0]["title"]
