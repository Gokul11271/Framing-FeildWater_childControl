"""/api/family/*, /api/notifications, /api/ivr/*"""
from __future__ import annotations

from pydantic import BaseModel
from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.responses import Response
from sqlalchemy.orm import Session

from ..database import get_db, parse_iso
from ..database import iso
from ..models import FamilyMember, Field, IrrigationSession, IvrCall, Notification, SmsMessage, User
from ..schemas import (FamilyIn, IvrScheduleIn, IvrWebhookIn, call_out, family_out, field_out,
                       notification_out, session_out)
from ..security import current_user
from ..services import ivr_service, phone_verify, sms_service

router = APIRouter(tags=["Family & IVR"])


# ------------------------------------------------------------------ family
@router.get("/family")
def list_family(db: Session = Depends(get_db), user: User = Depends(current_user)) -> list[dict]:
    return [family_out(m) for m in db.query(FamilyMember).filter_by(user_id=user.id)]


@router.post("/family", status_code=status.HTTP_201_CREATED)
def add_family(body: FamilyIn, db: Session = Depends(get_db), user: User = Depends(current_user)) -> dict:
    member = FamilyMember(user_id=user.id, **body.model_dump())
    db.add(member)
    db.commit()
    return family_out(member)


@router.delete("/family/{member_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_family(member_id: int, db: Session = Depends(get_db), user: User = Depends(current_user)) -> Response:
    member = db.get(FamilyMember, member_id)
    if not member or member.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Family member not found")
    db.delete(member)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/family/feed")
def family_feed(db: Session = Depends(get_db), user: User = Depends(current_user)) -> dict:
    """What a family member sees: fields, live irrigation status, recent history and alerts."""
    fields = db.query(Field).filter_by(user_id=user.id).all()
    sessions = (db.query(IrrigationSession).filter_by(user_id=user.id)
                .order_by(IrrigationSession.started_at.desc()).limit(20).all())
    notes = (db.query(Notification).filter_by(user_id=user.id, family_member_id=None)
             .order_by(Notification.created_at.desc()).limit(20).all())
    return {
        "farmer": {"name": user.name, "district": user.district, "village": user.village},
        "fields": [field_out(f) for f in fields],
        "running": [session_out(s) for s in sessions if s.status == "running"],
        "history": [session_out(s) for s in sessions],
        "notifications": [notification_out(n) for n in notes],
    }


@router.get("/notifications")
def notifications(request: Request, after: int | None = None, db: Session = Depends(get_db),
                  user: User = Depends(current_user)) -> list[dict]:
    """Account notifications, newest first. ?after=<id> returns only newer ones (for device polling);
    notifications caused by the calling phone (X-Device-Id) are left out."""
    q = db.query(Notification).filter_by(user_id=user.id, family_member_id=None)
    if after is not None:
        q = q.filter(Notification.id > after)
        device = request.headers.get("x-device-id")
        if device:
            q = q.filter((Notification.device_id.is_(None)) | (Notification.device_id != device))
    return [notification_out(n) for n in q.order_by(Notification.id.desc()).limit(50)]


@router.get("/notifications/latest-id")
def notifications_latest_id(db: Session = Depends(get_db), user: User = Depends(current_user)) -> dict:
    row = db.query(Notification.id).filter_by(user_id=user.id).order_by(Notification.id.desc()).first()
    return {"id": row[0] if row else 0}


# --------------------------------------------------------------------- IVR
def _resolve_target(db: Session, user: User, body: IvrScheduleIn) -> tuple[str, str, int | None]:
    if body.family_member_id is not None:
        member = db.get(FamilyMember, body.family_member_id)
        if not member or member.user_id != user.id:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Family member not found")
        phone, lang, fm_id = member.phone, body.language or member.language, member.id
    else:
        phone, lang, fm_id = body.phone or user.phone, body.language or user.language, None
    try:
        ivr_service.e164(phone)
    except ValueError as exc:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, str(exc)) from exc
    return phone, lang, fm_id


def _owned_session_id(db: Session, user: User, session_id: int | None, client_id: str | None = None) -> int | None:
    if session_id is None and client_id:
        row = db.query(IrrigationSession).filter_by(user_id=user.id, client_id=client_id).first()
        if row is None:
            raise HTTPException(status.HTTP_409_CONFLICT, "This irrigation is not on the server yet - check internet and try again")
        return row.id
    if session_id is None:
        return None
    s = db.get(IrrigationSession, session_id)
    if not s or s.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Irrigation session not found")
    return s.id


@router.post("/ivr/schedule", status_code=status.HTTP_201_CREATED)
def ivr_schedule(body: IvrScheduleIn, db: Session = Depends(get_db), user: User = Depends(current_user)) -> dict:
    phone, lang, fm_id = _resolve_target(db, user, body)
    call = ivr_service.create_call(db, user=user, phone=phone, language=lang,
                                   session_id=_owned_session_id(db, user, body.session_id),
                                   family_member_id=fm_id, scheduled_time=parse_iso(body.scheduled_at))
    db.commit()
    return call_out(call)


@router.post("/ivr/call", status_code=status.HTTP_201_CREATED)
async def ivr_call_now(body: IvrScheduleIn, db: Session = Depends(get_db),
                       user: User = Depends(current_user)) -> dict:
    phone, lang, fm_id = _resolve_target(db, user, body)
    call = ivr_service.create_call(db, user=user, phone=phone, language=lang, family_member_id=fm_id,
                                   purpose=body.purpose, session_id=_owned_session_id(db, user, body.session_id, body.session_client_id))
    await ivr_service.place_call(db, call)
    if call.call_status == "failed":
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, call.error or "Call failed")
    return call_out(call)


@router.post("/ivr/webhook")
async def ivr_webhook(request: Request, db: Session = Depends(get_db)):
    """Keypress callback. JSON {call_id, digit} from the mock IVR, or Twilio form data (?call_id=...&Digits=1)."""
    if request.headers.get("content-type", "").startswith("application/json"):
        body = IvrWebhookIn(**await request.json())
        call_id, digit, is_twilio = body.call_id, body.digit, False
    else:
        form = await request.form()
        call_id, is_twilio = request.query_params.get("call_id", ""), True
        digit = str(form.get("Digits") or request.query_params.get("Digits", ""))
    call = db.get(IvrCall, call_id)
    if call is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Unknown call")
    result = ivr_service.handle_digit(db, call, digit)
    if is_twilio:
        return Response(ivr_service.reply_twiml(call, digit), media_type="application/xml")
    return result


@router.api_route("/ivr/twiml", methods=["GET", "POST"], include_in_schema=False)
def ivr_twiml(call_id: str, db: Session = Depends(get_db)) -> Response:
    """TwiML for a call, fetched by Twilio when the call was placed with Url= instead of inline Twiml."""
    call = db.get(IvrCall, call_id)
    if call is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Unknown call")
    return Response(ivr_service.twiml(call, 0), media_type="application/xml")


@router.post("/ivr/status-callback", include_in_schema=False)
async def ivr_status_callback(request: Request, db: Session = Depends(get_db)) -> dict:
    """Twilio reports the final call status (no-answer, busy, failed, completed)."""
    form = await request.form()
    call = db.get(IvrCall, request.query_params.get("call_id", ""))
    if call and call.call_status in ("ringing", "scheduled"):
        twilio_status = str(form.get("CallStatus", ""))
        call.call_status = {"no-answer": "no_answer", "busy": "no_answer", "failed": "failed",
                            "canceled": "failed", "completed": "answered"}.get(twilio_status, call.call_status)
        db.commit()
    return {"ok": True}


@router.get("/ivr/status")
def ivr_status() -> dict:
    return {**ivr_service.status(), "sms": sms_service.status()}


# --------------------------------------------------------------------- SMS
def _sms_out(m: SmsMessage) -> dict:
    return {"id": m.id, "phone": m.phone, "kind": m.kind, "body": m.body, "status": m.status, "error": m.error,
            "provider": m.provider, "created_at": iso(m.created_at), "sent_at": iso(m.sent_at)}


@router.post("/sms/test", status_code=status.HTTP_201_CREATED)
async def sms_test(body: IvrScheduleIn, db: Session = Depends(get_db), user: User = Depends(current_user)) -> dict:
    phone, lang, fm_id = _resolve_target(db, user, body)
    msg = sms_service.queue(db, user=user, phone=phone, language=lang, kind="test", family_member_id=fm_id)
    await sms_service.send(db, msg)
    if msg.status == "failed":
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, msg.error or "SMS failed")
    return _sms_out(msg)


@router.get("/sms/history")
def sms_history(db: Session = Depends(get_db), user: User = Depends(current_user)) -> list[dict]:
    rows = db.query(SmsMessage).filter_by(user_id=user.id).order_by(SmsMessage.id.desc()).limit(50)
    return [_sms_out(m) for m in rows]


@router.get("/ivr/history")
def ivr_history(db: Session = Depends(get_db), user: User = Depends(current_user)) -> list[dict]:
    rows = db.query(IvrCall).filter_by(user_id=user.id).order_by(IvrCall.created_at.desc()).limit(50)
    return [call_out(c) for c in rows]


# ---------------------------------------------------- phone verification (Twilio trial)
class VerifyIn(BaseModel):
    phone: str
    name: str | None = None


@router.post("/phone/verify")
async def phone_verify_start(body: VerifyIn, user: User = Depends(current_user)) -> dict:
    """Twilio calls the number; the person types the returned code on their keypad."""
    try:
        return await phone_verify.start(body.phone, body.name or "")
    except ValueError as exc:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, str(exc)) from exc


@router.get("/phone/verified")
async def phone_verified(phones: str, user: User = Depends(current_user)) -> dict:
    """?phones=9876543210,9000000001 -> {"9876543210": true, ...}"""
    items = [p.strip() for p in phones.split(",") if p.strip()][:20]
    return {"verified": await phone_verify.status(items), "required": phone_verify.enabled()}
