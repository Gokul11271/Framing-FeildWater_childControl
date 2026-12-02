"""Farmer voice assistant: answers short farming questions in Tamil or English using
Google Gemini (free tier), grounded in the farmer's own field data.

The phone does speech-to-text and text-to-speech (free, built in); this service only
turns the question + field context into a short, safe answer.
"""
from __future__ import annotations

import logging
import os
from typing import Any

import httpx

from ..config import settings

log = logging.getLogger("farmwater.assistant")
GEMINI_URL = os.getenv("GEMINI_API_URL", "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent")

SYSTEM = """You are the farming assistant inside the Uzhavan Neervalam (உழவன் நீர்வளம்) irrigation app for farmers in Tamil Nadu, India.

Answer the farmer's question about farming: irrigation, water, crops, soil, weather, fertiliser timing, pests and diseases in general terms, and how to use this app.
- Reply in {language_name} only, in simple everyday words a farmer uses. No English technical words in a Tamil reply unless there is no common Tamil word.
- Keep it short: 2 to 4 sentences, because the answer is read aloud. No lists, no markdown, no symbols.
- Use the farmer's field details below when they are relevant (crop, stage, soil, area, today's weather and water plan). Do not repeat all of them.
- Do not give pesticide, fungicide or chemical names with doses. For pest or disease treatment, describe the sign to check and advise contacting the local agriculture officer or Krishi Vigyan Kendra (KVK).
- If you are not sure, say so briefly and suggest the agriculture officer. Never invent numbers.
- If the question is not about farming or this app, politely say you can only help with farming.

Farmer's field details:
{context}"""

LANG_NAMES = {"ta": "Tamil", "en": "English"}

NOT_SET_UP = {
    "ta": "குரல் உதவியாளர் இன்னும் அமைக்கப்படவில்லை. சேவையகத்தில் GEMINI_API_KEY சேர்க்க வேண்டும்.",
    "en": "The voice assistant is not set up yet. GEMINI_API_KEY needs to be added on the server.",
}
FAILED = {
    "ta": "மன்னிக்கவும், இப்போது பதில் தர முடியவில்லை. சிறிது நேரம் கழித்து மீண்டும் கேளுங்கள்.",
    "en": "Sorry, I can't answer right now. Please ask again in a little while.",
}
LIMITED = {
    "ta": "இன்றைய கேள்விகளின் எண்ணிக்கை முடிந்தது. நாளை மீண்டும் கேளுங்கள்.",
    "en": "You have reached today's question limit. Please ask again tomorrow.",
}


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
    """Ask Gemini. Raises RuntimeError with a readable message on failure."""
    lang = language if language in LANG_NAMES else "en"
    contents = []
    for q, a in (history or [])[-3:]:        # a little memory for follow-up questions
        contents += [{"role": "user", "parts": [{"text": q}]}, {"role": "model", "parts": [{"text": a}]}]
    contents.append({"role": "user", "parts": [{"text": question}]})
    body = {
        "systemInstruction": {"parts": [{"text": SYSTEM.format(language_name=LANG_NAMES[lang], context=context_text(ctx))}]},
        "contents": contents,
        "generationConfig": {"temperature": 0.4, "maxOutputTokens": 400},
    }
    async with httpx.AsyncClient(timeout=30.0) as client:
        resp = await client.post(GEMINI_URL.format(model=settings.gemini_model), json=body,
                                 headers={"x-goog-api-key": settings.gemini_api_key})
    if resp.status_code >= 400:
        try:
            err = resp.json().get("error", {})
            msg = f"Gemini {err.get('code', resp.status_code)}: {err.get('message', '')}"
        except ValueError:
            msg = f"Gemini HTTP {resp.status_code}"
        raise RuntimeError(msg[:300])
    data = resp.json()
    try:
        parts = data["candidates"][0]["content"]["parts"]
        text = " ".join(p.get("text", "") for p in parts).strip()
    except (KeyError, IndexError, TypeError):
        reason = (data.get("promptFeedback") or {}).get("blockReason") or (data.get("candidates") or [{}])[0].get("finishReason")
        raise RuntimeError(f"Gemini returned no answer ({reason})") from None
    if not text:
        raise RuntimeError("Gemini returned an empty answer")
    return text.replace("*", "").replace("#", "").strip()
