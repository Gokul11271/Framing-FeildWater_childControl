"""IVR: phone formatting, TwiML, Twilio request and error handling (network mocked - no real calls)."""
from __future__ import annotations

import asyncio
import types

import httpx
import pytest

from app.config import settings
from app.services import ivr_service


def _call(lang="ta", phone="9876543210"):
    return types.SimpleNamespace(id="abc-123", language=lang, phone=phone)


@pytest.mark.parametrize("raw,expected", [
    ("9876543210", "+919876543210"), ("98765 43210", "+919876543210"), ("09876543210", "+919876543210"),
    ("919876543210", "+919876543210"), ("+91 98765-43210", "+919876543210"), ("+15094501347", "+15094501347"),
])
def test_e164(raw, expected):
    assert ivr_service.e164(raw) == expected


def test_e164_rejects_garbage():
    with pytest.raises(ValueError):
        ivr_service.e164("12345")


def test_twiml_without_public_url_plays_twice_no_gather(monkeypatch):
    monkeypatch.setattr(settings, "public_base_url", "")
    xml = ivr_service.twiml(_call())
    assert "<Gather" not in xml and xml.count("<Say") == 2


def test_twiml_with_public_url_gathers_and_posts_back(monkeypatch):
    monkeypatch.setattr(settings, "public_base_url", "https://fw.example.com")
    xml = ivr_service.twiml(_call())
    assert '<Gather numDigits="1"' in xml and "https://fw.example.com/api/ivr/webhook?call_id=abc-123" in xml


def test_tamil_voice_modes(monkeypatch):
    monkeypatch.setattr(settings, "ivr_tamil_voice", "transliterated")
    xml = ivr_service.twiml(_call("ta"))
    assert "Polly.Aditi" in xml and "Vanakkam" in xml
    monkeypatch.setattr(settings, "ivr_tamil_voice", "google")
    xml = ivr_service.twiml(_call("ta"))
    assert "Google.ta-IN-Standard-A" in xml and "வணக்கம்" in xml


def test_reply_after_keypress(monkeypatch):
    monkeypatch.setattr(settings, "ivr_tamil_voice", "transliterated")
    assert "Nandri" in ivr_service.reply_twiml(_call("ta"), "1") and "<Hangup/>" in ivr_service.reply_twiml(_call("ta"), "1")
    assert "<Say" in ivr_service.reply_twiml(_call("en"), "3")


def test_status_reports_missing_settings(monkeypatch):
    monkeypatch.setattr(settings, "ivr_provider", "twilio")
    monkeypatch.setattr(settings, "twilio_from_number", "")
    st = ivr_service.status()
    assert st["ready"] is False and "TWILIO_FROM_NUMBER" in st["missing"]


def _patch_httpx(monkeypatch, handler):
    real = httpx.AsyncClient

    def fake(*a, **kw):
        kw["transport"] = httpx.MockTransport(handler)
        return real(*a, **kw)
    monkeypatch.setattr(ivr_service.httpx, "AsyncClient", fake)


def _twilio_settings(monkeypatch):
    monkeypatch.setattr(settings, "ivr_provider", "twilio")
    monkeypatch.setattr(settings, "twilio_account_sid", "ACtest")
    monkeypatch.setattr(settings, "twilio_auth_token", "tok")
    monkeypatch.setattr(settings, "twilio_from_number", "+15550001111")
    monkeypatch.setattr(settings, "public_base_url", "")


def test_twilio_request_uses_e164_and_from(monkeypatch):
    _twilio_settings(monkeypatch)
    seen = {}

    def handler(req: httpx.Request):
        seen["url"] = str(req.url)
        seen["body"] = dict(httpx.QueryParams(req.content.decode()))
        return httpx.Response(201, json={"sid": "CA123"})
    _patch_httpx(monkeypatch, handler)
    sid = asyncio.run(ivr_service._twilio_dial(_call()))
    assert sid == "CA123" and seen["url"].endswith("/Accounts/ACtest/Calls.json")
    assert seen["body"]["To"] == "+919876543210" and seen["body"]["From"] == "+15550001111"


def test_twilio_error_message_surfaces(monkeypatch):
    _twilio_settings(monkeypatch)
    _patch_httpx(monkeypatch, lambda req: httpx.Response(400, json={"code": 21219, "message": "The number is unverified."}))
    with pytest.raises(RuntimeError, match="not verified.*Twilio 21219"):
        asyncio.run(ivr_service._twilio_dial(_call()))


def test_trial_account_retry_without_callbacks(monkeypatch):
    _twilio_settings(monkeypatch)
    monkeypatch.setattr(settings, "public_base_url", "https://fw.example.com")
    bodies = []

    def handler(req):
        body = dict(httpx.QueryParams(req.content.decode()))
        bodies.append(body)
        if "StatusCallback" in body:
            return httpx.Response(400, json={"code": 0, "message": "Invalid or disallowed parameters provided - trial accounts have limited parameter access"})
        return httpx.Response(201, json={"sid": "CA9"})
    _patch_httpx(monkeypatch, handler)
    assert asyncio.run(ivr_service._twilio_dial(_call())) == "CA9"
    assert len(bodies) == 2 and "StatusCallback" not in bodies[1] and "Gather" in bodies[1]["Twiml"]



def test_trial_limits_fall_back_to_old_script_form(monkeypatch):
    _twilio_settings(monkeypatch)
    monkeypatch.setattr(settings, "public_base_url", "https://fw.example.com")
    bodies = []

    def handler(req):
        body = dict(httpx.QueryParams(req.content.decode()))
        bodies.append(body)
        if "action=" in body["Twiml"] or "StatusCallback" in body:
            return httpx.Response(400, json={"code": 0, "message": "Invalid or disallowed parameters provided - trial accounts have limited parameter access"})
        return httpx.Response(201, json={"sid": "CA7"})
    _patch_httpx(monkeypatch, handler)
    assert asyncio.run(ivr_service._twilio_dial(_call())) == "CA7"
    assert len(bodies) == 4 and "action=" not in bodies[-1]["Twiml"] and "<Gather" in bodies[-1]["Twiml"]


def test_other_errors_do_not_retry(monkeypatch):
    _twilio_settings(monkeypatch)
    calls = []
    _patch_httpx(monkeypatch, lambda req: (calls.append(1), httpx.Response(400, json={"code": 21219, "message": "unverified"}))[1])
    with pytest.raises(RuntimeError, match="21219"):
        asyncio.run(ivr_service._twilio_dial(_call()))
    assert len(calls) == 1


def test_twilio_falls_back_to_url_then_prototype(monkeypatch):
    _twilio_settings(monkeypatch)
    monkeypatch.setattr(settings, "public_base_url", "https://example.test")
    sent = []

    def handler(req: httpx.Request):
        body = dict(httpx.QueryParams(req.content.decode()))
        sent.append(body)
        if "Url" in body and body.get("Method") == "GET":
            return httpx.Response(201, json={"sid": "CAurl"})
        return httpx.Response(400, json={"code": 0, "message": "trial accounts have limited parameter access"})
    _patch_httpx(monkeypatch, handler)
    assert asyncio.run(ivr_service._twilio_dial(_call())) == "CAurl"
    assert sent[-1]["Url"].startswith("https://example.test/api/ivr/twiml?call_id=")


def test_hindi_call_uses_hindi_voice():
    xml = ivr_service.twiml(_call("hi"), 2)
    assert 'language="hi-IN"' in xml and "मोटर" in xml
    assert "धन्यवाद" in ivr_service.reply_twiml(_call("hi"), "1")


def test_hindi_sms_texts():
    from app.services import sms_service
    for kind in sms_service.TEXTS:
        txt = sms_service.text_for(kind, "hi", field="खेत", farmer="Ram", minutes=30)
        assert txt.startswith("உழவன் நீர்வளம்:") and any("ऀ" <= ch <= "ॿ" for ch in txt)


def test_unverified_number_gets_plain_help(monkeypatch):
    _twilio_settings(monkeypatch)
    _patch_httpx(monkeypatch, lambda req: httpx.Response(400, json={"code": 21219, "message": "The number +917845360554 is unverified."}))
    with pytest.raises(RuntimeError) as e:
        asyncio.run(ivr_service._twilio_dial(_call(phone="7845360554")))
    assert "+917845360554 is not verified" in str(e.value) and "Verified Caller IDs" in str(e.value)


def test_response_column_fits_timeout():
    from app.models import IvrCall
    assert IvrCall.__table__.c.response.type.length >= len("timeout")
