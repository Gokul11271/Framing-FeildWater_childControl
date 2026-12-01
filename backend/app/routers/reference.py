"""/api/crops, /api/soils, /api/methods, /api/districts (public reference data)"""
from __future__ import annotations

from fastapi import APIRouter, HTTPException, status

from .. import agronomy

router = APIRouter(tags=["Reference data"])


@router.get("/crops")
def list_crops() -> list[dict]:
    return [{k: v for k, v in c.items() if k != "stages"} for c in agronomy.data()["crops"]]


@router.get("/crops/{crop_id}")
def get_crop(crop_id: str) -> dict:
    try:
        return agronomy.crop(crop_id)
    except ValueError as exc:
        raise HTTPException(status.HTTP_404_NOT_FOUND, str(exc)) from exc


@router.get("/crops/{crop_id}/stages")
def get_stages(crop_id: str) -> list[dict]:
    return get_crop(crop_id)["stages"]


@router.get("/soils")
def list_soils() -> list[dict]:
    return agronomy.data()["soils"]


@router.get("/methods")
def list_methods() -> list[dict]:
    return agronomy.data()["methods"]


@router.get("/districts")
def list_districts() -> list[dict]:
    return agronomy.data()["districts"]
