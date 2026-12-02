"""Verified Caller ID flow for Twilio trial accounts (Twilio mocked - no real calls)."""
from __future__ import annotations

import asyncio
import os
import tempfile

os.environ.setdefault("DATABASE_URL", f"sqlite:///{os.path.join(tempfile.mkdtemp(), 'verify.db')}")
os.environ["SCHEDULER_ENABLED"] = "false"

import httpx  # noqa: E402

from app.config import settings  # noqa: E402
from app.services import phone_verify  # noqa: E402


def _setup(monkeypatch, handler):
    monkeypatch.setattr(settings, "ivr_provider", "twilio")
    monkeypatch.setattr(settings, "twilio_account_sid", "ACtest")
    monkeypatch.setattr(settings, "twilio_auth_token", "tok")
    monkeypatch.setattr(settings, "twilio_from_number", "+15550001111")
    monkeypatch.setattr(phone_verify, "_cache", (0.0, set()))
    real = httpx.AsyncClient
    monkeypatch.setattr(phone_verify.httpx, "AsyncClient", lambda *a, **kw: real(*a, transport=httpx.MockTransport(handler), **kw))


def test_start_returns_code_and_status(monkeypatch):
    posted = {}

    def handler(req):
        if req.method == "GET" and "OutgoingCallerIds" in str(req.url):
            return httpx.Response(200, json={"outgoing_caller_ids": [{"phone_number": "+916379912268"}]})
        if req.method == "GET":
            return httpx.Response(200, json={"incoming_phone_numbers": [{"phone_number": "+15550001111"}]})
        posted.update(dict(httpx.QueryParams(req.content.decode())))
        return httpx.Response(200, json={"validation_code": "482913", "phone_number": "+917845360554"})
    _setup(monkeypatch, handler)
    r = asyncio.run(phone_verify.start("7845360554", "Son"))
    assert r == {"status": "calling", "code": "482913", "phone": "+917845360554"}
    assert posted["PhoneNumber"] == "+917845360554" and posted["FriendlyName"] == "Son"
    st = asyncio.run(phone_verify.status(["6379912268", "7845360554"]))
    assert st == {"6379912268": True, "7845360554": False}


def test_already_verified_skips_call(monkeypatch):
    calls = []

    def handler(req):
        calls.append(req.method)
        return httpx.Response(200, json={"outgoing_caller_ids": [{"phone_number": "+917845360554"}]})
    _setup(monkeypatch, handler)
    assert asyncio.run(phone_verify.start("7845360554", "Son")) == {"status": "verified"}
    assert "POST" not in calls


def test_mock_provider_needs_no_verification(monkeypatch):
    monkeypatch.setattr(settings, "ivr_provider", "mock")
    assert asyncio.run(phone_verify.status(["9000000001"])) == {"9000000001": True}


def test_trial_account_falls_back_to_manual(monkeypatch):
    def handler(req):
        if req.method == "GET":
            return httpx.Response(200, json={"outgoing_caller_ids": []})
        return httpx.Response(400, json={"code": 10002, "message": "Sorry! Placing verification calls is not supported on trial accounts."})
    _setup(monkeypatch, handler)
    r = asyncio.run(phone_verify.start("7845360554", "Son"))
    assert r["status"] == "manual" and r["phone"] == "+917845360554" and "console.twilio.com" in r["url"]
