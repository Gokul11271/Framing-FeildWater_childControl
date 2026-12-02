"""Farmer voice assistant: answers short farming questions in Tamil or English using
Google Gemini (free tier), grounded in the farmer's own field data.

The phone does speech-to-text and text-to-speech (free, built in); this service only
turns the question + field context into a short, safe answer.
"""
from __future__ import annotations

import asyncio
import logging
import os
from typing import Any

import httpx

from ..config import settings

log = logging.getLogger("farmwater.assistant")
GEMINI_URL = os.getenv("GEMINI_API_URL", "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent")

SYSTEM = """You are the farming assistant inside the Uzhavan Neervalam (உழவன் நீர்வளம்) irrigation app for farmers in Tamil Nadu, India.

LANGUAGE (most important):
- First read the farmer's question carefully and understand what they are asking, whatever language or mix they use.
- {language_rule}
- A Tamil reply must use only Tamil script (no Devanagari or other scripts); a Hindi reply only Devanagari. Avoid English technical words when a common local word exists.

WHAT YOU HELP WITH:
1. Farming questions: irrigation, water, crops, varieties, sowing, soil, weather, fertiliser and manure timing, weeding, harvest, pests and diseases in general terms, government farm schemes in general terms.
2. Questions about using this app. Use only the app guide below. Explain the steps in simple words (which tab, which button).

APP GUIDE (the app has only these parts; never mention any other feature):
- Bottom tabs: Home, Fields, Plan, Ask (this assistant), Schemes, Family, Profile.
- Home: today's summary for the selected field - water decision, weather, irrigation status and quick buttons.
- Fields tab / Map & field: add a field, search the village, draw the boundary by tapping each corner on the satellite map (area is calculated automatically) or type the area, choose soil type (a suggestion is shown for the district), set motor HP or measure pump flow by filling a container and timing it.
- Crop & irrigation plan: select crop, variety, planting date (growth stage updates automatically every day, or set manually) and irrigation type (flood, furrow, drip, sprinkler).
- Plan tab - Water recommendation: how many litres, motor run time, interval in days and water depth, based on crop, stage, soil and live weather (FAO-56 / TNAU method). "How we calculated" shows the details.
- Plan tab - Weather: live weather and rain forecast; if rain is expected the app may advise to skip or reduce watering.
- Plan tab - Irrigation: start the timer when the motor is switched on; the app reminds you to switch the motor off and keeps the history.
- Family tab: add family members; they get an SMS or voice call (IVR) reminder in Tamil or English when the motor must be switched off. Keypad phones also work.
- Schemes tab: Central and Tamil Nadu State irrigation subsidy schemes (PMKSY drip/sprinkler, PM-KUSUM solar pumps, watershed, TN micro irrigation 100%/75%, CM solar pumpsets, electric motor pumpset 50% up to Rs 15,000, SWMA) with official apply links.
- Profile: language (Tamil / English), account, change PIN, sync, log out. Data works offline and syncs to the cloud when logged in.
- Ask tab: tap the mic and speak, or type; the answer is shown and read aloud. The speaker button plays it again.

ANSWER STYLE:
- Simple everyday words a farmer uses. 2 to 4 short sentences, because the answer is read aloud. No lists, no markdown, no symbols, no emojis.
- Keep names exactly as given (field names, place names, crop varieties); do not translate them.
- Never guess or mention a state, district or place that is not in the field details below (the reply language does not tell you where the farmer is).
- Use the farmer's field details below when relevant (crop, stage, soil, area, today's weather and water plan). Do not repeat all of them.
- Do not give pesticide, fungicide or chemical names with doses. For pest or disease treatment, describe the sign to check and advise contacting the local agriculture officer or Krishi Vigyan Kendra (KVK).
- If you are not sure, say so briefly and suggest the agriculture officer. Never invent numbers.
- If the question is not about farming or this app, politely say you can only help with farming and this app.

Farmer's field details:
{context}"""

LANG_NAMES = {"ta": "Tamil", "en": "English", "hi": "Hindi"}

NOT_SET_UP = {
    "ta": "குரல் உதவியாளர் இன்னும் அமைக்கப்படவில்லை. சேவையகத்தில் GEMINI_API_KEY சேர்க்க வேண்டும்.",
    "en": "The voice assistant is not set up yet. GEMINI_API_KEY needs to be added on the server.",
    "hi": "आवाज़ सहायक अभी सेट नहीं है। सर्वर पर GEMINI_API_KEY जोड़नी होगी।",
}
FAILED = {
    "ta": "மன்னிக்கவும், இப்போது பதில் தர முடியவில்லை. சிறிது நேரம் கழித்து மீண்டும் கேளுங்கள்.",
    "en": "Sorry, I can't answer right now. Please ask again in a little while.",
    "hi": "माफ़ कीजिए, अभी जवाब नहीं दे पा रहा हूँ। थोड़ी देर बाद फिर से पूछें।",
}
LIMITED = {
    "ta": "இன்றைய கேள்விகளின் எண்ணிக்கை முடிந்தது. நாளை மீண்டும் கேளுங்கள்.",
    "en": "You have reached today's question limit. Please ask again tomorrow.",
    "hi": "आज के सवालों की सीमा पूरी हो गई। कल फिर से पूछें।",
}


def detect_language(text: str, fallback: str = "ta") -> str:
    """'ta' for Tamil script, 'hi' for Devanagari (Hindi), 'en' for Latin letters only, else the fallback."""
    tamil = sum(1 for ch in text if "஀" <= ch <= "௿")
    hindi = sum(1 for ch in text if "ऀ" <= ch <= "ॿ")
    latin = sum(1 for ch in text if ch.isascii() and ch.isalpha())
    if tamil and tamil >= hindi and tamil >= latin * 0.3:
        return "ta"
    if hindi and hindi >= latin * 0.3:
        return "hi"
    if latin:
        return "en"
    return fallback if fallback in LANG_NAMES else "ta"


def _language_rule(lang: str) -> str:
    if lang == "ta":
        return "The farmer asked in Tamil. Reply in Tamil only."
    if lang == "hi":
        return "The farmer asked in Hindi. Reply in simple Hindi (Devanagari script) only."
    return ("The farmer asked in English letters. If it is English, reply in English only. If it is Tamil words "
            "written in English letters (Tanglish, e.g. 'thanni eppo vidanum'), reply in Tamil script only. If it is "
            "Hindi words written in English letters (Hinglish, e.g. 'paani kab dena hai'), reply in Hindi (Devanagari) only.")


def context_text(ctx: dict[str, Any] | None) -> str:
    """Turn the app's field snapshot into a few plain lines for the prompt."""
    if not ctx:
        return "(no field added yet)"
    labels = [("district", "District"), ("field", "Field"), ("area_acres", "Area (acres)"), ("crop", "Crop"),
              ("stage", "Growth stage"), ("soil", "Soil"), ("method", "Irrigation method"),
              ("weather", "Weather now"), ("rain_forecast", "Rain next 2 days"), ("plan", "Today's water plan"),
              ("irrigation", "Irrigation status")]
    lines = [f"- {label}: {str(ctx[key])[:200]}" for key, label in labels if ctx.get(key) not in (None, "")]
    return "\n".join(lines) or "(no field added yet)"


def ready() -> bool:
    return bool(settings.gemini_api_key)


async def answer(question: str, language: str, ctx: dict[str, Any] | None,
                 history: list[tuple[str, str]] | None = None) -> str:
    """Ask Gemini. Raises RuntimeError with a readable message on failure.
    `language` is the detected language of the question; the reply follows it."""
    lang = language if language in LANG_NAMES else "en"
    contents = []
    for q, a in (history or [])[-3:]:        # a little memory for follow-up questions
        contents += [{"role": "user", "parts": [{"text": q}]}, {"role": "model", "parts": [{"text": a}]}]
    contents.append({"role": "user", "parts": [{"text": question}]})
    body = {
        "systemInstruction": {"parts": [{"text": SYSTEM.format(language_rule=_language_rule(lang), context=context_text(ctx))}]},
        "contents": contents,
        # Newer Flash models "think" first and that counts against maxOutputTokens: leave plenty of room.
        "generationConfig": {"temperature": 0.4, "maxOutputTokens": 4096},
    }
    text, _ = await _generate(body)
    return text


def _models() -> list[str]:
    """Configured model first, then Google's always-current aliases as fallbacks."""
    out = []
    for m in (settings.gemini_model, "gemini-flash-latest", "gemini-flash-lite-latest"):
        if m and m not in out:
            out.append(m)
    return out


async def _generate(body: dict) -> tuple[str, str]:
    """Returns (answer text, model used). Tries the next model if one isn't available to this key."""
    last_error = "no model tried"
    async with httpx.AsyncClient(timeout=40.0) as client:
        for model in _models():
            resp = await client.post(GEMINI_URL.format(model=model), json=body,
                                     headers={"x-goog-api-key": settings.gemini_api_key})
            if resp.status_code >= 400:
                try:
                    err = resp.json().get("error", {})
                    last_error = f"Gemini {err.get('code', resp.status_code)} ({model}): {err.get('message', '')}"[:400]
                except ValueError:
                    last_error = f"Gemini HTTP {resp.status_code} ({model})"
                if resp.status_code in (500, 503):
                    # Google is briefly overloaded ("high demand"): wait a moment, retry once, then next model
                    await asyncio.sleep(1.5)
                    resp = await client.post(GEMINI_URL.format(model=model), json=body,
                                             headers={"x-goog-api-key": settings.gemini_api_key})
                    if resp.status_code < 400:
                        return _parse(resp.json(), model)
                    log.warning("%s - still busy, trying next model", last_error)
                    continue
                if resp.status_code in (404, 429) or (resp.status_code == 400 and "model" in last_error.lower()):
                    # model unavailable for this key, or its free quota is used up (quotas are per model)
                    log.warning("%s - trying next model", last_error)
                    continue
                raise RuntimeError(last_error)
            return _parse(resp.json(), model)
    raise RuntimeError(last_error)


def _parse(data: dict, model: str) -> tuple[str, str]:
    cand = (data.get("candidates") or [{}])[0]
    parts = (cand.get("content") or {}).get("parts") or []
    text = " ".join(p.get("text", "") for p in parts if not p.get("thought")).strip()
    if not text:
        reason = (data.get("promptFeedback") or {}).get("blockReason") or cand.get("finishReason") or "empty"
        raise RuntimeError(f"Gemini ({model}) returned no text (reason: {reason})")
    return text.replace("*", "").replace("#", "").strip(), model


# ------------------------------------------------------------- read aloud
_audio_cache: dict[str, bytes] = {}   # recent answers -> WAV, so replays cost nothing


def _wav(pcm: bytes, rate: int = 24000) -> bytes:
    """Wrap raw 16-bit mono PCM in a WAV header (some TTS models return audio/L16)."""
    import struct
    return (b"RIFF" + struct.pack("<I", 36 + len(pcm)) + b"WAVEfmt " + struct.pack("<IHHIIHH", 16, 1, 1, rate, rate * 2, 2, 16)
            + b"data" + struct.pack("<I", len(pcm)) + pcm)


async def speak(text: str, language: str) -> bytes:
    """Answer text -> WAV audio using a Gemini TTS model. Raises RuntimeError on failure."""
    import base64
    import hashlib
    key = hashlib.sha256(f"{language}|{text}".encode()).hexdigest()
    if key in _audio_cache:
        return _audio_cache[key]
    style = "Read this aloud in a warm, clear, slow voice for a farmer" + ({"ta": " in Tamil", "hi": " in Hindi"}.get(language, "")) + ": "
    body = {"contents": [{"parts": [{"text": style + text}]}],
            "generationConfig": {"responseModalities": ["AUDIO"],
                                 "speechConfig": {"voiceConfig": {"prebuiltVoiceConfig": {"voiceName": settings.gemini_tts_voice}}}}}
    async with httpx.AsyncClient(timeout=60.0) as client:
        resp = await client.post(GEMINI_URL.format(model=settings.gemini_tts_model), json=body,
                                 headers={"x-goog-api-key": settings.gemini_api_key})
        if resp.status_code in (500, 503):
            await asyncio.sleep(1.5)
            resp = await client.post(GEMINI_URL.format(model=settings.gemini_tts_model), json=body,
                                     headers={"x-goog-api-key": settings.gemini_api_key})
    if resp.status_code >= 400:
        try:
            msg = resp.json().get("error", {}).get("message", "")
        except ValueError:
            msg = ""
        raise RuntimeError(f"Gemini TTS {resp.status_code}: {msg}"[:300])
    try:
        inline = resp.json()["candidates"][0]["content"]["parts"][0]["inlineData"]
    except (KeyError, IndexError, TypeError):
        raise RuntimeError("Gemini TTS returned no audio") from None
    audio = base64.b64decode(inline["data"])
    if not audio.startswith(b"RIFF"):
        rate = 24000
        mime = inline.get("mimeType", "")
        if "rate=" in mime:
            rate = int(mime.split("rate=")[1].split(";")[0])
        audio = _wav(audio, rate)
    if len(_audio_cache) > 200:
        _audio_cache.pop(next(iter(_audio_cache)))
    _audio_cache[key] = audio
    return audio


async def check() -> dict:
    """Tiny live test for the setup page: does the key + model work?"""
    if not ready():
        return {"ok": False, "error": "GEMINI_API_KEY is not set on the server"}
    body = {"contents": [{"role": "user", "parts": [{"text": "Reply with the single word OK."}]}],
            "generationConfig": {"maxOutputTokens": 1024}}
    try:
        text, model = await _generate(body)
        return {"ok": True, "model": model, "reply": text[:50]}
    except Exception as exc:
        return {"ok": False, "error": str(exc), "models_tried": _models()}
