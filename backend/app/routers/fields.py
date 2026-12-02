"""/api/farms, /api/fields and /api/fields/{id}/crop"""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import Response
from sqlalchemy.orm import Session

from .. import agronomy
from ..database import get_db
from ..models import Farm, Field, FieldCrop, User
from ..schemas import FarmIn, FieldCropIn, FieldIn, field_out
from ..security import current_user

router = APIRouter(tags=["Farms & fields"])


def owned_field(db: Session, user: User, field_id: int) -> Field:
    field = db.get(Field, field_id)
    if not field or field.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Field not found")
    return field


def _validate_field(body: FieldIn) -> None:
    try:
        agronomy.soil(body.soil_id)
    except ValueError as exc:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, str(exc)) from exc


def apply_crop(db: Session, field: Field, body: FieldCropIn) -> FieldCrop:
    try:
        agronomy.method(body.method_id)
        if body.stage_id:
            stage_id = agronomy.current_stage_id(body.stage_id)
            agronomy.stage(body.crop_id, stage_id)
        elif body.planting_date:
            stage_id = agronomy.stage_for_planting_date(body.crop_id, body.planting_date)["id"]
        else:
            stage_id = agronomy.crop(body.crop_id)["stages"][0]["id"]
    except ValueError as exc:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, str(exc)) from exc
    current = field.active_crop
    if current and (current.crop_id, current.variety, current.planting_date, current.stage_id, current.method_id) == (
            body.crop_id, body.variety, body.planting_date, stage_id, body.method_id):
        return current
    for c in field.crops:
        c.active = False
    fc = FieldCrop(field_id=field.id, crop_id=body.crop_id, variety=body.variety,
                   planting_date=body.planting_date, stage_id=stage_id, method_id=body.method_id)
    field.crops.append(fc)
    return fc


@router.post("/farms", status_code=status.HTTP_201_CREATED)
def create_farm(body: FarmIn, user: User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    farm = Farm(user_id=user.id, **body.model_dump())
    db.add(farm)
    db.commit()
    return {"id": farm.id, "name": farm.name, "lat": farm.lat, "lng": farm.lng}


@router.get("/farms")
def list_farms(user: User = Depends(current_user), db: Session = Depends(get_db)) -> list[dict]:
    return [{"id": f.id, "name": f.name, "lat": f.lat, "lng": f.lng} for f in db.query(Farm).filter_by(user_id=user.id)]


@router.post("/fields", status_code=status.HTTP_201_CREATED)
def create_field(body: FieldIn, user: User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    _validate_field(body)
    data = body.model_dump(exclude={"boundary"})
    field = Field(user_id=user.id, boundary_geojson=body.boundary, **data)
    db.add(field)
    db.commit()
    return field_out(field)


@router.get("/fields")
def list_fields(user: User = Depends(current_user), db: Session = Depends(get_db)) -> list[dict]:
    return [field_out(f) for f in db.query(Field).filter_by(user_id=user.id).order_by(Field.id)]


@router.get("/fields/{field_id}")
def get_field(field_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    return field_out(owned_field(db, user, field_id))


@router.put("/fields/{field_id}")
def update_field(field_id: int, body: FieldIn, user: User = Depends(current_user),
                 db: Session = Depends(get_db)) -> dict:
    _validate_field(body)
    field = owned_field(db, user, field_id)
    for key, value in body.model_dump(exclude={"boundary", "client_id"}).items():
        setattr(field, key, value)
    field.boundary_geojson = body.boundary
    db.commit()
    return field_out(field)


@router.delete("/fields/{field_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_field(field_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)) -> Response:
    db.delete(owned_field(db, user, field_id))
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/fields/{field_id}/crop")
def set_field_crop(field_id: int, body: FieldCropIn, user: User = Depends(current_user),
                   db: Session = Depends(get_db)) -> dict:
    field = owned_field(db, user, field_id)
    apply_crop(db, field, body)
    db.commit()
    return field_out(field)
