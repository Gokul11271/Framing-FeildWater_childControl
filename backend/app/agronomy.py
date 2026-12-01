"""Loads shared/agronomy.json (crops, stages, soils, irrigation methods, districts)."""
from __future__ import annotations

import json
from datetime import date
from functools import lru_cache
from typing import Any

from .config import settings


@lru_cache(maxsize=1)
def data() -> dict[str, Any]:
    with open(settings.agronomy_path, encoding="utf-8") as fh:
        return json.load(fh)


def constants() -> dict[str, Any]:
    return data()["constants"]


def _by_id(items: list[dict], item_id: str, kind: str) -> dict:
    for item in items:
        if item["id"] == item_id:
            return item
    raise ValueError(f"Unknown {kind}: {item_id!r}")


def crop(crop_id: str) -> dict:
    return _by_id(data()["crops"], crop_id, "crop")


def stage(crop_id: str, stage_id: str) -> dict:
    return _by_id(crop(crop_id)["stages"], stage_id, "growth stage")


def soil(soil_id: str) -> dict:
    return _by_id(data()["soils"], soil_id, "soil type")


def method(method_id: str) -> dict:
    return _by_id(data()["methods"], method_id, "irrigation method")


def stage_for_planting_date(crop_id: str, planting_date: str, today: date | None = None) -> dict:
    """Growth stage implied by days since planting (clamped to the crop's last stage)."""
    days = ((today or date.today()) - date.fromisoformat(planting_date)).days
    c = crop(crop_id)
    if c.get("perennial"):  # trees: the season repeats every year
        days %= c["duration_days"]
    stages = c["stages"]
    for st in stages:
        if days <= st["to_day"]:
            return st
    return stages[-1]
