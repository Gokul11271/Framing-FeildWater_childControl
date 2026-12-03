"""Request bodies (pydantic) and response serializers."""
from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field as F

from .database import iso
from .models import Field, FamilyMember, IrrigationSession, IvrCall, Notification, User

Lang = Literal["ta", "en", "hi", "kn", "ml"]
Channel = Literal["app", "sms", "ivr"]
PHONE = r"^\+?[0-9]{10,13}$"


# ---------------------------------------------------------------- requests
class FamilyIn(BaseModel):
    client_id: str | None = None
    name: str = F(min_length=1, max_length=120)
    relation: str | None = None
    phone: str = F(pattern=PHONE)
    channel: Channel = "app"
    language: Lang = "ta"


class RegisterIn(BaseModel):
    name: str = F(min_length=2, max_length=120)
    phone: str = F(pattern=PHONE)
    pin: str = F(pattern=r"^[0-9]{4}$")
    district: str | None = None
    village: str | None = None
    language: Lang = "ta"
    reminder_channel: Channel = "app"
    lat: float | None = None
    lng: float | None = None
    family: list[FamilyIn] = []


class LoginIn(BaseModel):
    phone: str = F(pattern=PHONE)
    pin: str = F(pattern=r"^[0-9]{4}$")


class ChangePinIn(BaseModel):
    old_pin: str = F(pattern=r"^[0-9]{4}$")
    new_pin: str = F(pattern=r"^[0-9]{4}$")


class ProfileIn(BaseModel):
    name: str | None = F(default=None, min_length=2, max_length=120)
    district: str | None = None
    village: str | None = None
    language: Lang | None = None
    reminder_channel: Channel | None = None
    lat: float | None = None
    lng: float | None = None


class FarmIn(BaseModel):
    name: str = F(min_length=1, max_length=120)
    lat: float | None = None
    lng: float | None = None


class FieldIn(BaseModel):
    client_id: str | None = None
    farm_id: int | None = None
    name: str = F(min_length=1, max_length=120)
    area_acres: float = F(gt=0, le=10000)
    boundary: dict[str, Any] | None = None  # GeoJSON Polygon geometry
    soil_id: str
    lat: float | None = None
    lng: float | None = None
    pump_lpm: float | None = F(default=None, gt=0)


class FieldCropIn(BaseModel):
    crop_id: str
    variety: str | None = None
    planting_date: str | None = F(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$")
    stage_id: str | None = None
    method_id: str = "normal"


class WaterCalcIn(BaseModel):
    field_id: int | None = None
    crop_id: str | None = None
    growth_stage: str | None = None
    soil_type: str | None = None
    irrigation_type: str | None = None
    area_acres: float | None = F(default=None, gt=0)
    pump_lpm: float | None = F(default=None, gt=0)
    lat: float | None = None
    lng: float | None = None
    use_weather: bool = True


class ScheduleIn(BaseModel):
    field_id: int
    scheduled_at: str | None = None  # ISO time; default = now


class StartIn(BaseModel):
    field_id: int
    planned_minutes: int = F(gt=0, le=24 * 60)
    estimated_litres: float | None = None
    client_id: str | None = None


class CompleteIn(BaseModel):
    session_id: int


class IvrScheduleIn(BaseModel):
    phone: str | None = F(default=None, pattern=PHONE)
    family_member_id: int | None = None
    session_id: int | None = None
    session_client_id: str | None = None   # the phone's id for a running irrigation
    scheduled_at: str | None = None
    language: Lang | None = None
    purpose: Literal["motor_off", "motor_off_confirm"] = "motor_off"


class IvrWebhookIn(BaseModel):
    call_id: str
    digit: str = F(pattern=r"^([0-9*#]|timeout)$")


class SyncField(FieldIn):
    client_id: str
    crop: FieldCropIn | None = None


class SyncSession(BaseModel):
    client_id: str
    field_client_id: str
    status: Literal["running", "completed", "cancelled"]
    started_at: str
    planned_end: str
    ended_at: str | None = None
    planned_minutes: int
    estimated_litres: float | None = None
    completed_via: str | None = None


class SyncIn(BaseModel):
    profile: ProfileIn | None = None
    fields: list[SyncField] = []
    family: list[FamilyIn] = []
    sessions: list[SyncSession] = []


# --------------------------------------------------------------- responses
def user_out(u: User) -> dict:
    return {"id": u.id, "name": u.name, "phone": u.phone, "district": u.district, "village": u.village,
            "language": u.language, "reminder_channel": u.reminder_channel, "lat": u.lat, "lng": u.lng}


def field_out(f: Field) -> dict:
    c = f.active_crop
    return {
        "id": f.id, "client_id": f.client_id, "farm_id": f.farm_id, "name": f.name,
        "area_acres": f.area_acres, "boundary": f.boundary_geojson, "soil_id": f.soil_id,
        "lat": f.lat, "lng": f.lng, "pump_lpm": f.pump_lpm,
        "crop": None if c is None else {
            "crop_id": c.crop_id, "variety": c.variety, "planting_date": c.planting_date,
            "stage_id": c.stage_id, "method_id": c.method_id,
        },
        "updated_at": iso(f.updated_at),
    }


def session_out(s: IrrigationSession) -> dict:
    return {"id": s.id, "client_id": s.client_id, "field_id": s.field_id, "status": s.status,
            "started_at": iso(s.started_at), "planned_end": iso(s.planned_end), "ended_at": iso(s.ended_at),
            "planned_minutes": s.planned_minutes, "estimated_litres": s.estimated_litres,
            "completed_via": s.completed_via}


def family_out(m: FamilyMember) -> dict:
    return {"id": m.id, "client_id": m.client_id, "name": m.name, "relation": m.relation,
            "phone": m.phone, "channel": m.channel, "language": m.language}


def notification_out(n: Notification) -> dict:
    return {"id": n.id, "family_member_id": n.family_member_id, "kind": n.kind, "title": n.title,
            "message": n.message, "status": n.status, "created_at": iso(n.created_at)}


def call_out(c: IvrCall) -> dict:
    return {"id": c.id, "phone": c.phone, "language": c.language, "purpose": c.purpose,
            "session_id": c.session_id, "family_member_id": c.family_member_id,
            "scheduled_time": iso(c.scheduled_time), "call_status": c.call_status, "provider": c.provider,
            "response": c.response, "script": c.script, "error": c.error, "created_at": iso(c.created_at)}
