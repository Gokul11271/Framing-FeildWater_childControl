"""App notifications for the farmer and family members.

Notifications are stored in the `notifications` table (the family feed reads
them). Push delivery through Firebase Cloud Messaging plugs in at `_deliver`;
until FCM credentials are configured they are kept as 'queued' records that
the app picks up when it syncs.
"""
from __future__ import annotations

import logging
from contextvars import ContextVar

from sqlalchemy.orm import Session

from ..models import Field, FamilyMember, IrrigationSession, Notification, User

log = logging.getLogger("farmwater.notify")
current_device: ContextVar[str | None] = ContextVar("current_device", default=None)

TEXT = {
    "irrigation_started": {"en": ("Irrigation started: {field}", "{farmer} started irrigation for about {minutes} min."),
                           "ta": ("பாசனம் தொடங்கியது: {field}", "{farmer} சுமார் {minutes} நிமிடம் பாசனம் தொடங்கினார்."),
                           "hi": ("सिंचाई शुरू हुई: {field}", "{farmer} ने लगभग {minutes} मिनट के लिए सिंचाई शुरू की।")},
    "irrigation_completed": {"en": ("Irrigation completed: {field}", "Motor switched OFF ({via})."),
                             "ta": ("பாசனம் முடிந்தது: {field}", "மோட்டார் அணைக்கப்பட்டது ({via})."),
                             "hi": ("सिंचाई पूरी हुई: {field}", "मोटर बंद हो गई ({via})।")},
    "motor_off_reminder": {"en": ("Please switch OFF the motor", "Irrigation time for {field} is over."),
                           "ta": ("மோட்டாரை அணைக்கவும்", "{field} வயலின் பாசன நேரம் முடிந்தது."),
                           "hi": ("कृपया मोटर बंद करें", "{field} खेत की सिंचाई का समय पूरा हो गया।")},
}


def _text(user: User, kind: str, **values) -> tuple[str, str]:
    t = TEXT[kind].get(user.language, TEXT[kind]["en"])
    return t[0].format(**values), t[1].format(**values)


def _deliver(n: Notification) -> None:
    log.info("notify user=%s member=%s: %s", n.user_id, n.family_member_id, n.title)


def notify(db: Session, user: User, kind: str, title: str, message: str, include_family: bool = True) -> None:
    device = current_device.get()
    rows = [Notification(user_id=user.id, kind=kind, title=title, message=message, device_id=device)]
    if include_family:
        for fm in db.query(FamilyMember).filter_by(user_id=user.id, channel="app"):
            rows.append(Notification(user_id=user.id, family_member_id=fm.id, kind=kind, title=title, message=message, device_id=device))
    for n in rows:
        db.add(n)
        _deliver(n)


def _field_name(db: Session, session: IrrigationSession) -> str:
    field = db.get(Field, session.field_id)
    return field.name if field else "Field"


def irrigation_started(db: Session, user: User, session: IrrigationSession) -> None:
    from . import sms_service  # local import: avoids a cycle via ivr_service
    notify(db, user, "irrigation_started", *_text(user, "irrigation_started", field=_field_name(db, session),
                                                  farmer=user.name, minutes=session.planned_minutes))
    sms_service.on_started(db, user, session)


def irrigation_completed(db: Session, user: User, session: IrrigationSession, via: str = "app") -> None:
    from . import sms_service
    notify(db, user, "irrigation_completed", *_text(user, "irrigation_completed", field=_field_name(db, session),
                                                    via="IVR" if via == "ivr" else "App"))
    sms_service.on_completed(db, user, session)


def motor_off_reminder(db: Session, user: User, session: IrrigationSession) -> None:
    notify(db, user, "motor_off_reminder", *_text(user, "motor_off_reminder", field=_field_name(db, session)),
           include_family=False)
