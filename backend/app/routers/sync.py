"""/api/sync: offline-first sync for the mobile app.

The phone keeps everything in local storage and pushes a snapshot whenever it
is online. Records are matched by the phone's `client_id`. The server is the
authority for two things the phone cannot know about while offline:
  * a session completed by IVR keypress (completed state is sticky), and
  * a session extended by IVR (the later planned_end wins).
"""
from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from ..database import get_db, iso, parse_iso, utcnow
from ..models import FamilyMember, Field, IrrigationSession, User
from ..schemas import SyncIn, family_out, field_out, session_out, user_out
from ..security import current_user
from ..services import notification_service
from .fields import apply_crop

router = APIRouter(tags=["Sync"])


def _find(db: Session, model, user_id: int, client_id: str | None):
    """Match by the phone's client_id; "srv-<id>" means a row created on the server (e.g. restored after login)."""
    row = db.query(model).filter_by(user_id=user_id, client_id=client_id).first()
    if row is None and client_id and client_id.startswith("srv-") and client_id[4:].isdigit():
        row = db.get(model, int(client_id[4:]))
        if row is not None and row.user_id == user_id and row.client_id is None:
            row.client_id = client_id
        else:
            row = None
    return row


@router.post("/sync")
def sync(body: SyncIn, db: Session = Depends(get_db), user: User = Depends(current_user)) -> dict:
    if body.profile:
        for key, value in body.profile.model_dump(exclude_unset=True).items():
            setattr(user, key, value)

    field_ids: dict[str, int] = {}
    for f in body.fields:
        field = _find(db, Field, user.id, f.client_id)
        if field is None:
            field = Field(user_id=user.id, client_id=f.client_id)
            db.add(field)
        for key in ("name", "area_acres", "soil_id", "lat", "lng", "pump_lpm"):
            setattr(field, key, getattr(f, key))
        field.boundary_geojson = f.boundary
        db.flush()
        if f.crop:
            apply_crop(db, field, f.crop)
        field_ids[f.client_id] = field.id

    for m in body.family:
        member = _find(db, FamilyMember, user.id, m.client_id)
        if member is None:
            member = FamilyMember(user_id=user.id)
            db.add(member)
        for key, value in m.model_dump().items():
            setattr(member, key, value)
    keep = {m.client_id for m in body.family}
    for member in db.query(FamilyMember).filter_by(user_id=user.id):
        if member.client_id and member.client_id not in keep:
            db.delete(member)

    for s in body.sessions:
        fid = field_ids.get(s.field_client_id)
        if fid is None:
            continue
        row = _find(db, IrrigationSession, user.id, s.client_id)
        planned_end = parse_iso(s.planned_end)
        if row is None:
            row = IrrigationSession(user_id=user.id, field_id=fid, client_id=s.client_id, status=s.status,
                                    started_at=parse_iso(s.started_at), planned_end=planned_end,
                                    ended_at=parse_iso(s.ended_at), planned_minutes=s.planned_minutes,
                                    estimated_litres=s.estimated_litres, completed_via=s.completed_via,
                                    reminder_sent=s.status != "running")
            db.add(row)
            db.flush()
            if s.status == "running":
                notification_service.irrigation_started(db, user, row)
            elif s.status == "completed":
                notification_service.irrigation_completed(db, user, row, via=s.completed_via or "app")
        elif row.status == "running":
            if planned_end and planned_end > row.planned_end:
                row.planned_end, row.planned_minutes, row.reminder_sent = planned_end, s.planned_minutes, False
            if s.status != "running":
                row.status, row.ended_at = s.status, parse_iso(s.ended_at) or utcnow()
                row.completed_via = s.completed_via or "app"
                if s.status == "completed":
                    notification_service.irrigation_completed(db, user, row, via=row.completed_via)

    db.commit()
    fields = db.query(Field).filter_by(user_id=user.id).all()
    sessions = (db.query(IrrigationSession).filter_by(user_id=user.id)
                .order_by(IrrigationSession.started_at.desc()).limit(100).all())
    by_id = {f.id: f.client_id for f in fields}
    return {
        "synced_at": iso(utcnow()),
        "user": user_out(user),
        "fields": [field_out(f) for f in fields],
        "family": [family_out(m) for m in db.query(FamilyMember).filter_by(user_id=user.id)],
        "sessions": [{**session_out(s), "field_client_id": by_id.get(s.field_id)} for s in sessions],
    }
