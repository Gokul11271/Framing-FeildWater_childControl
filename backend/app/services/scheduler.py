"""Background scheduler (restart-safe: state lives in the database, not in memory).

Every tick it:
  * finds running irrigation sessions whose planned end has passed and sends the
    "switch off the motor" reminder (app notification + IVR calls), once;
  * dials IVR calls whose scheduled time has arrived.
"""
from __future__ import annotations

import asyncio
import logging

from ..config import settings
from ..database import SessionLocal, utcnow
from ..models import IrrigationSession, IvrCall, User
from . import ivr_service, notification_service

log = logging.getLogger("farmwater.scheduler")


async def tick() -> None:
    db = SessionLocal()
    try:
        now = utcnow()
        due = (db.query(IrrigationSession)
               .filter(IrrigationSession.status == "running",
                       IrrigationSession.planned_end <= now,
                       IrrigationSession.reminder_sent.is_(False))
               .all())
        for session in due:
            user = db.get(User, session.user_id)
            notification_service.motor_off_reminder(db, user, session)
            for phone, lang, fm_id in ivr_service.reminder_targets(db, user):
                ivr_service.create_call(db, user=user, phone=phone, language=lang,
                                        session_id=session.id, family_member_id=fm_id)
            session.reminder_sent = True
        db.commit()

        calls = (db.query(IvrCall)
                 .filter(IvrCall.call_status == "scheduled", IvrCall.scheduled_time <= utcnow())
                 .all())
        for call in calls:
            await ivr_service.place_call(db, call)
    except Exception:
        log.exception("scheduler tick failed")
        db.rollback()
    finally:
        db.close()


async def run_forever() -> None:
    while True:
        await tick()
        await asyncio.sleep(settings.scheduler_interval_sec)
