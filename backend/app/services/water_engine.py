"""FarmWater water-requirement engine (FAO-56 / TNAU based).

This is a line-for-line twin of app/js/services/engine.js (the on-device offline
engine). backend/tests/test_engine_parity.py runs both and checks they agree, so
change them together.

Method
------
1. Crop evapotranspiration:      ETc = ET0 x Kc(stage)
2a. Paddy (ponded) model:        net depth = stage ponding depth (TNAU);
                                 interval = ponding / (ETc + soil percolation)
2b. Upland crops:                TAW = soil AWC x root depth; RAW = p x TAW
                                 interval = RAW / ETc (drip: daily); net = ETc x interval
3. Weather:                      effective rain = 0.8 x forecast rain over the next
                                 2 days (only days with rain probability >= 50 %)
                                 heavy rain -> SKIP; rain covers >= 80 % of need (or
                                 >= 50 % outside a critical stage) -> POSTPONE;
                                 rain covers >= 25 % -> REDUCE; otherwise IRRIGATE
4. Gross depth = net / method efficiency; litres = mm x acres x 4046.86
5. Duration = litres / pump flow (L/min)

All results are estimates for decision support, not a guarantee.
"""
from __future__ import annotations

import math
from typing import Any

from .. import agronomy


def _r1(x: float) -> float:
    """Round half up to 1 decimal (identical to the JS engine; avoids banker's rounding)."""
    return math.floor(x * 10 + 0.5) / 10


def _r0(x: float) -> int:
    return int(math.floor(x + 0.5))


def calculate(
    *,
    crop_id: str,
    stage_id: str,
    soil_id: str,
    method_id: str,
    area_acres: float,
    et0_mm: float | None = None,
    forecast: list[dict[str, Any]] | None = None,
    pump_lpm: float | None = None,
    tmax_c: float | None = None,
) -> dict[str, Any]:
    if area_acres is None or area_acres <= 0:
        raise ValueError("Field area must be greater than zero")

    k = agronomy.constants()
    crop = agronomy.crop(crop_id)
    stage = agronomy.stage(crop_id, stage_id)
    soil = agronomy.soil(soil_id)
    method = agronomy.method(method_id)

    et0 = et0_mm if et0_mm and et0_mm > 0 else k["default_et0_mm_day"]
    pump = pump_lpm if pump_lpm and pump_lpm > 0 else k["default_pump_lpm"]
    kc = stage["kc"]
    etc = et0 * kc
    eff = method["efficiency"]
    advisories: list[str] = []

    # --- 1. Base (weather-independent) requirement -------------------------
    if crop["model"] == "paddy":
        ponding = stage.get("ponding_mm", 0)
        if ponding <= 0:
            net, interval = 0.0, 0
        else:
            daily_loss = etc + soil["percolation_mm_day"]
            interval = max(1, min(k["max_interval_days"], math.floor(ponding / daily_loss)))
            net = float(ponding)
    else:
        taw = soil["awc_mm_per_m"] * stage["root_m"]
        raw = taw * crop["p"]
        if etc <= 0:
            net, interval = 0.0, 0
        elif method_id == "drip":
            interval, net = 1, etc
        else:
            interval = max(1, min(k["max_interval_days"], math.floor(raw / etc)))
            net = min(raw, etc * interval)

    # --- 2. Weather adjustment ---------------------------------------------
    look = (forecast or [])[: k["rain_lookahead_days"]]
    wet_days = [d for d in look if (d.get("rain_prob") or 0) >= k["rain_probability_threshold_pct"]]
    eff_rain = sum((d.get("rain_mm") or 0) * k["effective_rain_factor"] for d in wet_days)
    heavy = any((d.get("rain_mm") or 0) >= k["heavy_rain_mm"] for d in wet_days)

    if net <= 0:
        decision, reason, applied_net = "SKIP", "no_water_needed", 0.0
        if crop["model"] == "paddy":
            reason = "drain_before_harvest"
    elif heavy:
        decision, reason, applied_net = "SKIP", "heavy_rain", 0.0
    elif eff_rain >= 0.8 * net or (eff_rain >= 0.5 * net and not stage.get("critical")):
        decision, reason, applied_net = "POSTPONE", "rain_expected", 0.0
    elif eff_rain >= 0.25 * net:
        decision, reason, applied_net = "REDUCE", "partial_rain", net - eff_rain
    else:
        reason = "light_rain" if eff_rain > 0 else "no_rain" if forecast else "no_forecast"
        decision, applied_net = "IRRIGATE", net

    # --- 3. Volumes and duration ---------------------------------------------
    litres_per_mm = area_acres * k["litres_per_mm_per_acre"]
    gross = net / eff
    applied_gross = applied_net / eff
    base_litres = gross * litres_per_mm
    litres = applied_gross * litres_per_mm
    duration = math.ceil(litres / pump) if litres > 0 else 0
    base_duration = math.ceil(base_litres / pump) if base_litres > 0 else 0

    # --- 4. Risk + advisories -------------------------------------------------
    score = soil["waterlog_base"] + (2 if heavy else 1 if eff_rain > 0 else 0)
    risk = "low" if score <= 1 else "medium" if score == 2 else "high"

    if stage.get("critical"):
        advisories.append("critical_stage")
    if duration > k["long_session_minutes"]:
        advisories.append("split_sessions")
    if tmax_c is not None and tmax_c >= 35:
        advisories.append("irrigate_early_morning")
    if method_id == "normal" and soil_id in ("sandy", "red_sandy_loam") and crop["model"] != "paddy":
        advisories.append("consider_drip")
    if risk == "high":
        advisories.append("waterlogging_risk")

    return {
        "decision": decision,
        "reason": reason,
        "advisories": advisories,
        "crop_id": crop_id,
        "stage_id": stage_id,
        "soil_id": soil_id,
        "method_id": method_id,
        "area_acres": area_acres,
        "et0_mm": _r1(et0),
        "kc": kc,
        "etc_mm_day": _r1(etc),
        "efficiency": eff,
        "net_mm": _r1(net),
        "gross_mm": _r1(gross),
        "effective_rain_mm": _r1(eff_rain),
        "applied_gross_mm": _r1(applied_gross),
        "base_water_litres": _r0(base_litres),
        "water_litres": _r0(litres),
        "pump_lpm": pump,
        "base_duration_minutes": base_duration,
        "duration_minutes": duration,
        "interval_days": interval,
        "waterlogging_risk": risk,
        "estimate": True,
    }
