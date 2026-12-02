"""SMS alerts (Twilio, or mock). Messages are queued in the database and sent by the
scheduler, so nothing is lost if the server restarts or Twilio is briefly unreachable.

When SMS goes out
-----------------
* Irrigation started   -> family members who chose SMS
* Timer finished       -> farmer (if SMS) + family who chose SMS: "switch OFF the motor"
* Motor switched OFF   -> family who chose SMS or voice call: "irrigation completed"
"""
from __future__ import annotations

import logging

import httpx
from sqlalchemy.orm import Session

from ..config import settings
from ..database import utcnow
from ..models import FamilyMember, Field, IrrigationSession, SmsMessage, User
from . import ivr_service

log = logging.getLogger("farmwater.sms")

TEXTS = {
    "motor_off_reminder": {
        "hi": "உழவன் நீர்வளம்: {field} खेत की सिंचाई का समय पूरा हो गया। कृपया अभी मोटर बंद करें।",
        "en": "Uzhavan Neervalam: Irrigation time for {field} is over. Please switch OFF the motor now.",
        "ta": "உழவன் நீர்வளம்: {field} வயலுக்கான நீர்ப்பாசன நேரம் முடிந்தது. தயவுசெய்து மோட்டாரை உடனே அணைக்கவும்.",
        "kn": "உழவன் நீர்வளம்: {field} ಹೊಲದ ನೀರಾವರಿ ಸಮಯ ಮುಗಿದಿದೆ. ದಯವಿಟ್ಟು ಈಗ ಮೋಟಾರ್ ಆಫ್ ಮಾಡಿ.",
        "ml": "உழவன் நீர்வளம்: {field} വയലിലെ ജലസേചന സമയം കഴിഞ്ഞു. ദയവായി ഇപ്പോൾ മോട്ടോർ ഓഫ് ചെയ്യുക.",
    },
    "irrigation_completed": {
        "hi": "உழவன் நீர்வளம்: {farmer} ने {field} खेत की सिंचाई पूरी की ({minutes} मिनट)। मोटर बंद है।",
        "en": "Uzhavan Neervalam: {farmer} finished irrigating {field} ({minutes} min). Motor is OFF.",
        "ta": "உழவன் நீர்வளம்: {farmer} {field} வயலில் பாசனத்தை முடித்தார் ({minutes} நிமி). மோட்டார் அணைக்கப்பட்டது.",
        "kn": "உழவன் நீர்வளம்: {farmer} {field} ಹೊಲದ ನೀರಾವರಿ ಮುಗಿಸಿದರು ({minutes} ನಿಮಿ). ಮೋಟಾರ್ ಆಫ್ ಆಗಿದೆ.",
        "ml": "உழவன் நீர்வளம்: {farmer} {field} വയലിലെ ജലസേചനം പൂർത്തിയാക്കി ({minutes} മിനി). മോട്ടോർ ഓഫ് ആണ്.",
    },
    "irrigation_started": {
        "hi": "உழவன் நீர்வளம்: {farmer} ने {field} खेत में लगभग {minutes} मिनट के लिए सिंचाई शुरू की।",
        "en": "Uzhavan Neervalam: {farmer} started irrigating {field} for about {minutes} min.",
        "ta": "உழவன் நீர்வளம்: {farmer} {field} வயலில் சுமார் {minutes} நிமிடம் பாசனம் தொடங்கினார்.",
        "kn": "உழவன் நீர்வளம்: {farmer} {field} ಹೊಲದಲ್ಲಿ ಸುಮಾರು {minutes} ನಿಮಿಷ ನೀರಾವರಿ ಆರಂಭಿಸಿದರು.",
        "ml": "உழவன் நீர்வளம்: {farmer} {field} വയലിൽ ഏകദേശം {minutes} മിനിറ്റ് ജലസേചനം തുടങ്ങി.",
    },
    "test": {
        "hi": "உழவன் நீர்வளம்: परीक्षण संदेश। SMS सूचनाएँ काम कर रही हैं।",
        "en": "Uzhavan Neervalam: test message. SMS alerts are working.",
        "ta": "உழவன் நீர்வளம்: சோதனை செய்தி. SMS அறிவிப்புகள் வேலை செய்கின்றன.",
        "kn": "உழவன் நீர்வளம்: ಪರೀಕ್ಷಾ ಸಂದೇಶ. SMS ಸೂಚನೆಗಳು ಕೆಲಸ ಮಾಡುತ್ತಿವೆ.",
        "ml": "உழவன் நீர்வளம்: പരീക്ഷണ സന്ദേശം. SMS അറിയിപ്പുകൾ പ്രവർത്തിക്കുന്നു.",
    },
}


def text_for(kind: str, language: str, **values) -> str:
    t = TEXTS[kind]
    return t.get(language, t["en"]).format(**values)


def queue(db: Session, *, user: User, phone: str, language: str, kind: str, session_id: int | None = None,
          family_member_id: int | None = None, **values) -> SmsMessage:
    msg = SmsMessage(user_id=user.id, family_member_id=family_member_id, session_id=session_id, phone=phone, kind=kind,
                     body=text_for(kind, language, **values), provider=settings.sms_provider)
    db.add(msg)
    db.flush()
    return msg


def status() -> dict:
    missing = []
    if settings.sms_provider == "twilio":
        missing = [k for k, v in (("TWILIO_ACCOUNT_SID", settings.twilio_account_sid), ("TWILIO_AUTH_TOKEN", settings.twilio_auth_token),
                                  ("TWILIO_FROM_NUMBER", settings.twilio_from_number)) if not v]
    return {"provider": settings.sms_provider, "ready": not missing, "missing": missing}


async def _twilio_send(msg: SmsMessage) -> str:
    st = status()
    if not st["ready"]:
        raise RuntimeError("Twilio not configured, missing: " + ", ".join(st["missing"]))
    url = f"https://api.twilio.com/2010-04-01/Accounts/{settings.twilio_account_sid}/Messages.json"
    async with httpx.AsyncClient(timeout=15.0) as client:
        resp = await client.post(url, auth=(settings.twilio_account_sid, settings.twilio_auth_token),
                                 data={"To": ivr_service.e164(msg.phone), "From": settings.twilio_from_number, "Body": msg.body})
    if resp.status_code >= 400:
        try:
            err = resp.json()
            raise RuntimeError(ivr_service.twilio_error(err, ivr_service.e164(msg.phone)))
        except ValueError:
            raise RuntimeError(f"Twilio HTTP {resp.status_code}") from None
    return resp.json().get("sid", "")


async def send(db: Session, msg: SmsMessage) -> SmsMessage:
    try:
        if msg.provider == "twilio":
            msg.provider_ref = await _twilio_send(msg)
        else:
            msg.provider_ref = f"mock-{msg.id}"
            log.info("[mock SMS] to %s: %s", msg.phone, msg.body)
        msg.status, msg.sent_at, msg.error = "sent", utcnow(), None
    except Exception as exc:
        log.error("SMS %s to %s failed: %s", msg.id, msg.phone, exc)
        msg.status, msg.error = "failed", str(exc)
    db.commit()
    return msg


# ------------------------------------------------------------- event hooks
def _context(db: Session, user: User, session: IrrigationSession) -> dict:
    field = db.get(Field, session.field_id)
    end = session.ended_at or utcnow()
    minutes = max(1, round((end - session.started_at).total_seconds() / 60)) if session.started_at else session.planned_minutes
    return {"farmer": user.name, "field": field.name if field else "Field", "minutes": minutes}


def _family(db: Session, user: User, channels: tuple[str, ...]):
    return db.query(FamilyMember).filter(FamilyMember.user_id == user.id, FamilyMember.channel.in_(channels)).all()


def on_started(db: Session, user: User, session: IrrigationSession) -> None:
    ctx = _context(db, user, session)
    ctx["minutes"] = session.planned_minutes
    for fm in _family(db, user, ("sms",)):
        queue(db, user=user, phone=fm.phone, language=fm.language, kind="irrigation_started",
              session_id=session.id, family_member_id=fm.id, **ctx)


def on_timer_end(db: Session, user: User, session: IrrigationSession) -> None:
    ctx = _context(db, user, session)
    if user.reminder_channel == "sms":
        queue(db, user=user, phone=user.phone, language=user.language, kind="motor_off_reminder", session_id=session.id, **ctx)
    for fm in _family(db, user, ("sms",)):
        queue(db, user=user, phone=fm.phone, language=fm.language, kind="motor_off_reminder",
              session_id=session.id, family_member_id=fm.id, **ctx)


def on_completed(db: Session, user: User, session: IrrigationSession) -> None:
    """Motor switched OFF: SMS to family on SMS, a short voice call to family on voice call."""
    ctx = _context(db, user, session)
    for fm in _family(db, user, ("sms",)):
        queue(db, user=user, phone=fm.phone, language=fm.language, kind="irrigation_completed",
              session_id=session.id, family_member_id=fm.id, **ctx)
    for fm in _family(db, user, ("ivr",)):
        # placed by the scheduler within a few seconds; no keypress needed
        ivr_service.create_call(db, user=user, phone=fm.phone, language=fm.language, session_id=session.id,
                                family_member_id=fm.id, purpose="motor_off_confirm")
