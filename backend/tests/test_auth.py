"""Login / logout / change PIN / lockout / phone formats."""
from __future__ import annotations

import os
import tempfile

os.environ.setdefault("DATABASE_URL", f"sqlite:///{os.path.join(tempfile.mkdtemp(), 'auth.db')}")
os.environ["SCHEDULER_ENABLED"] = "false"
os.environ["IVR_PROVIDER"] = "mock"

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402
from app.routers import auth as auth_router  # noqa: E402


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


def _register(client, phone, pin="2468"):
    r = client.post("/api/auth/register", json={"name": "Test Farmer", "phone": phone, "pin": pin})
    assert r.status_code == 201, r.text
    return r.json()["token"]


def test_phone_formats_are_one_account(client):
    _register(client, "+91 98400 11111".replace(" ", ""))
    assert client.post("/api/auth/register", json={"name": "Dup", "phone": "9840011111", "pin": "1111"}).status_code == 409
    assert client.post("/api/auth/login", json={"phone": "919840011111", "pin": "2468"}).status_code == 200


def test_logout_revokes_only_this_phone(client):
    _register(client, "9840022222")
    a = client.post("/api/auth/login", json={"phone": "9840022222", "pin": "2468"}).json()["token"]
    b = client.post("/api/auth/login", json={"phone": "9840022222", "pin": "2468"}).json()["token"]
    assert client.post("/api/auth/logout", headers={"Authorization": f"Bearer {a}"}).json()["ok"]
    assert client.get("/api/user/profile", headers={"Authorization": f"Bearer {a}"}).status_code == 401
    assert client.get("/api/user/profile", headers={"Authorization": f"Bearer {b}"}).status_code == 200
    # logging out twice / without a token is harmless
    assert client.post("/api/auth/logout", headers={"Authorization": f"Bearer {a}"}).status_code == 200
    assert client.post("/api/auth/logout").status_code == 200


def test_logout_all(client):
    t1 = _register(client, "9840033333")
    t2 = client.post("/api/auth/login", json={"phone": "9840033333", "pin": "2468"}).json()["token"]
    r = client.post("/api/auth/logout-all", headers={"Authorization": f"Bearer {t1}"}).json()
    assert r["sessions_ended"] == 2
    assert client.get("/api/user/profile", headers={"Authorization": f"Bearer {t2}"}).status_code == 401


def test_change_pin(client):
    t = _register(client, "9840044444")
    h = {"Authorization": f"Bearer {t}"}
    assert client.put("/api/auth/pin", headers=h, json={"old_pin": "0000", "new_pin": "1357"}).status_code == 401
    assert client.put("/api/auth/pin", headers=h, json={"old_pin": "2468", "new_pin": "1357"}).status_code == 200
    assert client.post("/api/auth/login", json={"phone": "9840044444", "pin": "2468"}).status_code == 401
    assert client.post("/api/auth/login", json={"phone": "9840044444", "pin": "1357"}).status_code == 200


def test_lockout_after_wrong_pins(client):
    _register(client, "9840055555")
    for _ in range(auth_router.MAX_FAILS):
        assert client.post("/api/auth/login", json={"phone": "9840055555", "pin": "0000"}).status_code == 401
    # even the right PIN is refused while locked
    r = client.post("/api/auth/login", json={"phone": "9840055555", "pin": "2468"})
    assert r.status_code == 429 and "Too many" in r.json()["detail"]
    auth_router._fails.clear()
    assert client.post("/api/auth/login", json={"phone": "9840055555", "pin": "2468"}).status_code == 200
