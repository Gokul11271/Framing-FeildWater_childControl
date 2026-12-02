"""Voice assistant: Gemini request shape, grounding, limits and failures (network mocked, no real calls)."""
from __future__ import annotations

import os
import tempfile

os.environ.setdefault("DATABASE_URL", f"sqlite:///{os.path.join(tempfile.mkdtemp(), 'assist.db')}")
os.environ["SCHEDULER_ENABLED"] = "false"

import httpx  # noqa: E402
import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.config import settings  # noqa: E402
from app.main import app  # noqa: E402
from app.services import assistant_service  # noqa: E402


@pytest.fixture()
def client(monkeypatch):
    with TestClient(app) as c:
        yield c


def _auth(client, phone):
    r = client.post("/api/auth/register", json={"name": "Murugan", "phone": phone, "pin": "2468", "language": "ta"})
    return {"Authorization": f"Bearer {r.json()['token']}"}


def _fake_gemini(monkeypatch, reply="நாளை மாலை பாசனம் செய்யுங்கள்.", status=200, seen=None):
    real = httpx.AsyncClient

    def handler(req):
        if seen is not None:
            seen["url"], seen["headers"], seen["json"] = str(req.url), dict(req.headers), __import__("json").loads(req.content)
        if status != 200:
            return httpx.Response(status, json={"error": {"code": status, "message": "Resource has been exhausted"}})
        return httpx.Response(200, json={"candidates": [{"content": {"parts": [{"text": reply}]}}]})
    monkeypatch.setattr(assistant_service.httpx, "AsyncClient", lambda *a, **kw: real(*a, transport=httpx.MockTransport(handler), **kw))


def test_not_configured(client, monkeypatch):
    monkeypatch.setattr(settings, "gemini_api_key", "")
    r = client.post("/api/assistant/ask", headers=_auth(client, "9840088001"), json={"question": "Hi", "language": "en"}).json()
    assert r["status"] == "not_configured" and "not set up" in r["answer"]


def test_answer_grounded_in_field(client, monkeypatch):
    monkeypatch.setattr(settings, "gemini_api_key", "test-key")
    seen = {}
    _fake_gemini(monkeypatch, reply="**நாளை** மாலை பாசனம் செய்யுங்கள்.", seen=seen)
    h = _auth(client, "9840088002")
    r = client.post("/api/assistant/ask", headers=h, json={
        "question": "இன்று தண்ணீர் விடலாமா?", "language": "ta",
        "context": {"crop": "Paddy", "stage": "Vegetative", "soil": "Clay", "rain_forecast": "12 mm, 80%"}}).json()
    assert r["status"] == "ok" and r["answer"] == "நாளை மாலை பாசனம் செய்யுங்கள்."   # markdown stripped
    sys_text = seen["json"]["systemInstruction"]["parts"][0]["text"]
    assert "Tamil" in sys_text and "Crop: Paddy" in sys_text and "Rain next 2 days: 12 mm, 80%" in sys_text
    assert seen["headers"]["x-goog-api-key"] == "test-key" and "key=" not in seen["url"]
    assert client.get("/api/assistant/history", headers=h).json()[-1]["question"] == "இன்று தண்ணீர் விடலாமா?"


def test_gemini_error_gives_friendly_answer(client, monkeypatch):
    monkeypatch.setattr(settings, "gemini_api_key", "test-key")
    _fake_gemini(monkeypatch, status=429)
    r = client.post("/api/assistant/ask", headers=_auth(client, "9840088003"), json={"question": "Rain?", "language": "en"}).json()
    assert r["status"] == "error" and r["answer"].startswith("Sorry")


def test_daily_limit(client, monkeypatch):
    monkeypatch.setattr(settings, "gemini_api_key", "test-key")
    monkeypatch.setattr(settings, "assistant_daily_limit", 2)
    _fake_gemini(monkeypatch, reply="ok")
    h = _auth(client, "9840088004")
    statuses = [client.post("/api/assistant/ask", headers=h, json={"question": f"q{i}", "language": "en"}).json()["status"] for i in range(3)]
    assert statuses == ["ok", "ok", "limited"]


def test_thinking_parts_ignored_and_model_fallback(client, monkeypatch):
    monkeypatch.setattr(settings, "gemini_api_key", "test-key")
    monkeypatch.setattr(settings, "gemini_model", "gemini-gone")
    calls = []
    real = httpx.AsyncClient

    def handler(req):
        calls.append(str(req.url))
        if "gemini-gone" in str(req.url):
            return httpx.Response(404, json={"error": {"code": 404, "message": "models/gemini-gone is not found"}})
        return httpx.Response(200, json={"candidates": [{"content": {"parts": [
            {"text": "internal reasoning", "thought": True}, {"text": "Irrigate in the evening."}]}}]})
    monkeypatch.setattr(assistant_service.httpx, "AsyncClient", lambda *a, **kw: real(*a, transport=httpx.MockTransport(handler), **kw))
    r = client.post("/api/assistant/ask", headers=_auth(client, "9840088005"), json={"question": "When?", "language": "en"}).json()
    assert r["status"] == "ok" and r["answer"] == "Irrigate in the evening."
    assert "gemini-flash-latest" in calls[1]
    assert client.get("/api/assistant/check").json()["ok"] is True


def test_error_detail_returned(client, monkeypatch):
    monkeypatch.setattr(settings, "gemini_api_key", "bad")
    real = httpx.AsyncClient
    monkeypatch.setattr(assistant_service.httpx, "AsyncClient", lambda *a, **kw: real(*a, transport=httpx.MockTransport(
        lambda req: httpx.Response(400, json={"error": {"code": 400, "message": "API key not valid. Please pass a valid API key."}})), **kw))
    r = client.post("/api/assistant/ask", headers=_auth(client, "9840088006"), json={"question": "Hi", "language": "en"}).json()
    assert r["status"] == "error" and "API key not valid" in r["error"]
    chk = client.get("/api/assistant/check").json()
    assert chk["ok"] is False and "API key not valid" in chk["error"] and "bad" not in chk["error"]


def test_busy_model_retries_then_falls_back(client, monkeypatch):
    monkeypatch.setattr(settings, "gemini_api_key", "test-key")
    monkeypatch.setattr(settings, "gemini_model", "busy-model")
    real_sleep = assistant_service.asyncio.sleep
    monkeypatch.setattr(assistant_service.asyncio, "sleep", lambda s: real_sleep(0))
    calls = []
    real = httpx.AsyncClient

    def handler(req):
        calls.append(str(req.url))
        if "busy-model" in str(req.url):
            return httpx.Response(503, json={"error": {"code": 503, "message": "This model is currently experiencing high demand."}})
        return httpx.Response(200, json={"candidates": [{"content": {"parts": [{"text": "Fine."}]}}]})
    monkeypatch.setattr(assistant_service.httpx, "AsyncClient", lambda *a, **kw: real(*a, transport=httpx.MockTransport(handler), **kw))
    r = client.post("/api/assistant/ask", headers=_auth(client, "9840088007"), json={"question": "Ok?", "language": "en"}).json()
    assert r["status"] == "ok" and r["answer"] == "Fine."
    assert sum("busy-model" in c for c in calls) == 2 and "gemini-flash-latest" in calls[2]


def test_speak_returns_wav_and_caches(client, monkeypatch):
    import base64
    monkeypatch.setattr(settings, "gemini_api_key", "test-key")
    assistant_service._audio_cache.clear()
    calls = []
    real = httpx.AsyncClient

    def handler(req):
        calls.append(__import__("json").loads(req.content))
        pcm = b"\x00\x01" * 2400
        return httpx.Response(200, json={"candidates": [{"content": {"parts": [{"inlineData": {
            "mimeType": "audio/L16;codec=pcm;rate=24000", "data": base64.b64encode(pcm).decode()}}]}}]})
    monkeypatch.setattr(assistant_service.httpx, "AsyncClient", lambda *a, **kw: real(*a, transport=httpx.MockTransport(handler), **kw))
    h = _auth(client, "9840088008")
    r = client.post("/api/assistant/speak", headers=h, json={"text": "வணக்கம்", "language": "ta"})
    assert r.status_code == 200 and r.headers["content-type"] == "audio/wav" and r.content[:4] == b"RIFF"
    assert calls[0]["generationConfig"]["responseModalities"] == ["AUDIO"] and "Tamil" in calls[0]["contents"][0]["parts"][0]["text"]
    client.post("/api/assistant/speak", headers=h, json={"text": "வணக்கம்", "language": "ta"})
    assert len(calls) == 1   # second time from cache


def test_reply_language_follows_question(client, monkeypatch):
    from app.services.assistant_service import detect_language
    assert detect_language("இன்று தண்ணீர் விடலாமா?") == "ta"
    assert detect_language("When should I add fertiliser?", "ta") == "en"
    assert detect_language("paddy-க்கு எப்போ தண்ணீர்?") == "ta"
    assert detect_language("123?", "en") == "en"

    monkeypatch.setattr(settings, "gemini_api_key", "test-key")
    seen = {}
    _fake_gemini(monkeypatch, reply="Water the paddy tomorrow evening.", seen=seen)
    h = _auth(client, "9840088050")
    # app is set to Tamil, but the farmer asked in English -> English answer
    r = client.post("/api/assistant/ask", headers=h, json={"question": "Should I water today?", "language": "ta"}).json()
    assert r["status"] == "ok" and r["language"] == "en"
    sys_text = seen["json"]["systemInstruction"]["parts"][0]["text"]
    assert "reply in English only" in sys_text and "Family tab" in sys_text


def test_tanglish_question_gets_tamil_voice(client, monkeypatch):
    # Tanglish question, Tamil-script answer -> marked Tamil so it is read aloud in Tamil
    monkeypatch.setattr(settings, "gemini_api_key", "test-key")
    _fake_gemini(monkeypatch, reply="நாளை மாலை தண்ணீர் விடுங்கள்.")
    h = _auth(client, "9840088051")
    r = client.post("/api/assistant/ask", headers=h, json={"question": "thanni eppo vidanum", "language": "en"}).json()
    assert r["language"] == "ta"


def test_hindi_detection_and_rule():
    assert assistant_service.detect_language("आज पानी देना चाहिए?", "ta") == "hi"
    assert assistant_service.detect_language("இன்று தண்ணீர்?", "hi") == "ta"
    assert "Hindi" in assistant_service._language_rule("hi")
    assert "Hinglish" in assistant_service._language_rule("en")
    assert assistant_service.FAILED["hi"] and assistant_service.LIMITED["hi"]
