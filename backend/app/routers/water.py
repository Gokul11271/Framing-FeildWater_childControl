"""/api/water/*, /api/weather/*, /api/irrigation/*"""
from __future__ import annotations

from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from .. import agronomy
from ..database import get_db, iso, parse_iso, utcnow
from ..models import Field, IrrigationPlan, IrrigationSession, User, WeatherSnapshot
from ..schemas import CompleteIn, ScheduleIn, StartIn, WaterCalcIn, session_out
from ..security import current_user
from ..services import notification_service, water_engine, weather_service
from .fields import owned_field

router = APIRouter(tags=["Water, weather & irrigation"])


def _field_location(field: Field, user: User) -> tuple[float | None, float | None]:
    return (field.lat, field.lng) if field.lat is not None else (user.lat, user.lng)


async def _field_weather(db: Session, field: Field, user: User) -> dict | None:
    lat, lng = _field_location(field, user)
    if lat is None or lng is None:
        return None
    fc = await weather_service.get_forecast(lat, lng)
    if fc:
        today = fc["daily"][0] if fc["daily"] else {}
        db.add(WeatherSnapshot(field_id=field.id, temperature_c=fc["current"]["temperature_c"],
                               rainfall_mm=today.get("rain_mm"), forecast=fc))
        db.commit()
    return fc


async def recommend_for_field(db: Session, field: Field, user: User) -> dict:
    crop = field.active_crop
    if crop is None:
        raise HTTPException(status.HTTP_409_CONFLICT, "Add a crop to this field first")
    stage_id = crop.stage_id
    if crop.planting_date:  # keep the stage current as days pass
        stage_id = agronomy.stage_for_planting_date(crop.crop_id, crop.planting_date)["id"]
    fc = await _field_weather(db, field, user)
    result = water_engine.calculate(
        crop_id=crop.crop_id, stage_id=stage_id, soil_id=field.soil_id, method_id=crop.method_id,
        area_acres=field.area_acres, pump_lpm=field.pump_lpm, **weather_service.engine_inputs(fc))
    result["field_id"] = field.id
    result["weather_source"] = fc["source"] if fc else "unavailable"
    return result


@router.post("/water/calculate")
async def calculate(body: WaterCalcIn, db: Session = Depends(get_db),
                    user: User = Depends(current_user)) -> dict:
    if body.field_id is not None:
        field = owned_field(db, user, body.field_id)
        return await recommend_for_field(db, field, user)
    if not all([body.crop_id, body.growth_stage, body.soil_type, body.irrigation_type, body.area_acres]):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY,
                            "Give field_id, or crop_id + growth_stage + soil_type + irrigation_type + area_acres")
    fc = None
    if body.use_weather and body.lat is not None and body.lng is not None:
        fc = await weather_service.get_forecast(body.lat, body.lng)
    try:
        result = water_engine.calculate(
            crop_id=body.crop_id, stage_id=body.growth_stage, soil_id=body.soil_type,
            method_id=body.irrigation_type, area_acres=body.area_acres, pump_lpm=body.pump_lpm,
            **weather_service.engine_inputs(fc))
    except ValueError as exc:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, str(exc)) from exc
    result["weather_source"] = fc["source"] if fc else "unavailable"
    return result


@router.get("/weather/point")
async def weather_at_point(lat: float = Query(ge=-90, le=90), lng: float = Query(ge=-180, le=180)) -> dict:
    fc = await weather_service.get_forecast(lat, lng)
    if fc is None:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Weather service unavailable")
    return fc


@router.get("/weather/{field_id}")
async def field_weather(field_id: int, db: Session = Depends(get_db), user: User = Depends(current_user)) -> dict:
    fc = await _field_weather(db, owned_field(db, user, field_id), user)
    if fc is None:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Weather unavailable (no location or offline)")
    return {"source": fc["source"], "current": fc["current"], "today": fc["daily"][0] if fc["daily"] else None}


@router.get("/weather/forecast/{field_id}")
async def field_forecast(field_id: int, db: Session = Depends(get_db), user: User = Depends(current_user)) -> dict:
    fc = await _field_weather(db, owned_field(db, user, field_id), user)
    if fc is None:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Weather unavailable (no location or offline)")
    return fc


@router.get("/irrigation/recommendation/{field_id}")
async def recommendation(field_id: int, db: Session = Depends(get_db), user: User = Depends(current_user)) -> dict:
    return await recommend_for_field(db, owned_field(db, user, field_id), user)


@router.post("/irrigation/schedule", status_code=status.HTTP_201_CREATED)
async def schedule(body: ScheduleIn, db: Session = Depends(get_db), user: User = Depends(current_user)) -> dict:
    field = owned_field(db, user, body.field_id)
    rec = await recommend_for_field(db, field, user)
    plan = IrrigationPlan(field_id=field.id, decision=rec["decision"], water_litres=rec["water_litres"],
                          duration_min=rec["duration_minutes"],
                          scheduled_at=parse_iso(body.scheduled_at) or utcnow(), details=rec)
    db.add(plan)
    db.commit()
    return {"id": plan.id, "field_id": field.id, "scheduled_at": iso(plan.scheduled_at), "recommendation": rec}


@router.post("/irrigation/start", status_code=status.HTTP_201_CREATED)
def start(body: StartIn, db: Session = Depends(get_db), user: User = Depends(current_user)) -> dict:
    field = owned_field(db, user, body.field_id)
    running = db.query(IrrigationSession).filter_by(field_id=field.id, status="running").first()
    if running:
        raise HTTPException(status.HTTP_409_CONFLICT, "Irrigation is already running on this field")
    now = utcnow()
    session = IrrigationSession(user_id=user.id, field_id=field.id, client_id=body.client_id, status="running",
                                started_at=now, planned_end=now + timedelta(minutes=body.planned_minutes),
                                planned_minutes=body.planned_minutes, estimated_litres=body.estimated_litres)
    db.add(session)
    db.flush()
    notification_service.irrigation_started(db, user, session)
    db.commit()
    return session_out(session)


@router.post("/irrigation/complete")
def complete(body: CompleteIn, db: Session = Depends(get_db), user: User = Depends(current_user)) -> dict:
    session = db.get(IrrigationSession, body.session_id)
    if not session or session.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Irrigation session not found")
    if session.status == "running":
        session.status = "completed"
        session.ended_at = utcnow()
        session.completed_via = "app"
        notification_service.irrigation_completed(db, user, session, via="app")
        db.commit()
    return session_out(session)


@router.get("/irrigation/history")
def history(field_id: int | None = None, limit: int = Query(50, le=500),
            db: Session = Depends(get_db), user: User = Depends(current_user)) -> list[dict]:
    q = db.query(IrrigationSession).filter_by(user_id=user.id)
    if field_id is not None:
        q = q.filter_by(field_id=field_id)
    return [session_out(s) for s in q.order_by(IrrigationSession.started_at.desc()).limit(limit)]
