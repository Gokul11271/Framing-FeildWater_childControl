"""App notifications for the farmer and family members.

Notifications are stored in the `notifications` table (the family feed reads
them). Push delivery through Firebase Cloud Messaging plugs in at `_deliver`;
until FCM credentials are configured they are kept as 'queued' records that
the app picks up when it syncs.
"""
from __future__ import annotations

import logging

from sqlalchemy.orm import Session

from ..models import Field, FamilyMember, IrrigationSession, Notification, User

log = logging.getLogger("farmwater.notify")


def _deliver(n: Notification) -> None:
    log.info("notify user=%s member=%s: %s", n.user_id, n.family_member_id, n.title)


def notify(db: Session, user: User, kind: str, title: str, message: str, include_family: bool = True) -> None:
    rows = [Notification(user_id=user.id, kind=kind, title=title, message=message)]
    if include_family:
        for fm in db.query(FamilyMember).filter_by(user_id=user.id, channel="app"):
            rows.append(Notification(user_id=user.id, family_member_id=fm.id, kind=kind, title=title, message=message))
    for n in rows:
        db.add(n)
        _deliver(n)


def _field_name(db: Session, session: IrrigationSession) -> str:
    field = db.get(Field, session.field_id)
    return field.name if field else "Field"


def irrigation_started(db: Session, user: User, session: IrrigationSession) -> None:
    from . import sms_service  # local import: avoids a cycle via ivr_service
    notify(db, user, "irrigation_started", f"Irrigation started: {_field_name(db, session)}",
           f"{user.name} started irrigation for about {session.planned_minutes} minutes.")
    sms_service.on_started(db, user, session)


def irrigation_completed(db: Session, user: User, session: IrrigationSession, via: str = "app") -> None:
    from . import sms_service
    notify(db, user, "irrigation_completed", f"Irrigation completed: {_field_name(db, session)}",
           f"Motor switched off (confirmed via {via.upper()}).")
    sms_service.on_completed(db, user, session)


def motor_off_reminder(db: Session, user: User, session: IrrigationSession) -> None:
    notify(db, user, "motor_off_reminder", "Please switch OFF the motor",
           f"Planned irrigation time for {_field_name(db, session)} is complete.", include_family=False)
