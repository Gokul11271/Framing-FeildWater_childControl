"""/api/assistant/* - voice assistant questions and history."""
from __future__ import annotations

from datetime import timedelta
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import Response
from pydantic import BaseModel, Field as F
from sqlalchemy.orm import Session

from ..config import settings
from ..database import get_db, iso, utcnow
from ..models import AssistantMessage, User
from ..security import current_user
from ..services import assistant_service

router = APIRouter(tags=["Voice assistant"])


class AskIn(BaseModel):
    question: str = F(min_length=1, max_length=500)
    language: Literal["ta", "en", "hi"] = "ta"
    context: dict[str, Any] | None = None


def _out(m: AssistantMessage) -> dict:
    return {"id": m.id, "question": m.question, "answer": m.answer, "language": m.language,
            "status": m.status, "created_at": iso(m.created_at)}


@router.post("/assistant/ask")
async def ask(body: AskIn, db: Session = Depends(get_db), user: User = Depends(current_user)) -> dict:
    question = body.question.strip()
    # Reply in the language the farmer actually used (Tamil script -> Tamil, English -> English);
    # the app language is only the fallback for messages without letters.
    lang = assistant_service.detect_language(question, body.language)
    if not assistant_service.ready():
        return {"answer": assistant_service.NOT_SET_UP[lang], "status": "not_configured"}

    since = utcnow() - timedelta(hours=24)
    used = db.query(AssistantMessage).filter(AssistantMessage.user_id == user.id, AssistantMessage.created_at >= since,
                                             AssistantMessage.status == "ok").count()
    if used >= settings.assistant_daily_limit:
        return {"answer": assistant_service.LIMITED[lang], "status": "limited"}

    recent = (db.query(AssistantMessage).filter_by(user_id=user.id, status="ok")
              .order_by(AssistantMessage.id.desc()).limit(3).all())
    history = [(m.question, m.answer) for m in reversed(recent) if utcnow() - m.created_at < timedelta(minutes=30)]
    error = None
    try:
        text = await assistant_service.answer(question, lang, body.context, history)
        status = "ok"
        lang = assistant_service.detect_language(text, lang)   # Tanglish questions get Tamil answers
    except Exception as exc:  # network, quota, safety block
        assistant_service.log.warning("assistant failed for user %s: %s", user.id, exc)
        text, status, error = assistant_service.FAILED[lang], "error", str(exc)
    msg = AssistantMessage(user_id=user.id, language=lang, question=question, answer=text, status=status)
    db.add(msg)
    db.commit()
    return {**_out(msg), "error": error, "remaining_today": max(0, settings.assistant_daily_limit - used - (status == "ok"))}


class SpeakIn(BaseModel):
    text: str = F(min_length=1, max_length=1500)
    language: Literal["ta", "en", "hi"] = "ta"


@router.post("/assistant/speak")
async def speak(body: SpeakIn, user: User = Depends(current_user)) -> Response:
    """Answer -> WAV audio, so read-aloud works even on phones without a Tamil voice."""
    if not assistant_service.ready():
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Assistant is not set up")
    try:
        audio = await assistant_service.speak(body.text, body.language)
    except Exception as exc:
        assistant_service.log.warning("tts failed: %s", exc)
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, str(exc)) from exc
    return Response(audio, media_type="audio/wav", headers={"Cache-Control": "private, max-age=86400"})


@router.get("/assistant/check")
async def check() -> dict:
    """Open in a browser to test the Gemini setup. Shows Gemini's error message, never the key."""
    return await assistant_service.check()


@router.get("/assistant/history")
def history(db: Session = Depends(get_db), user: User = Depends(current_user)) -> list[dict]:
    rows = (db.query(AssistantMessage).filter_by(user_id=user.id)
            .order_by(AssistantMessage.id.desc()).limit(30).all())
    return [_out(m) for m in reversed(rows)]
