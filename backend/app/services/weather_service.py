"""Weather for a field location via Open-Meteo (free, no API key).

Open-Meteo provides daily FAO-56 Penman-Monteith reference evapotranspiration
(ET0), which feeds straight into the water engine. IMD can replace this later by
returning the same normalised shape.
"""
from __future__ import annotations

import logging
import time
from typing import Any

import httpx

from ..config import settings

log = logging.getLogger("farmwater.weather")
_cache: dict[tuple[float, float], tuple[float, dict[str, Any]]] = {}


CURRENT = "temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,cloud_cover,wind_speed_10m,weather_code,is_day"
HOURLY = "temperature_2m,precipitation_probability,precipitation,weather_code"
DAILY = ("temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,"
         "et0_fao_evapotranspiration,weather_code")


def _normalise(raw: dict[str, Any]) -> dict[str, Any]:
    cur = raw.get("current", {})
    d = raw.get("daily", {})
    h = raw.get("hourly", {})
    hours = [{"time": t, "temp_c": h["temperature_2m"][i], "rain_prob": h["precipitation_probability"][i] or 0,
              "rain_mm": h["precipitation"][i] or 0.0, "code": h["weather_code"][i]} for i, t in enumerate(h.get("time", []))]
    days = []
    for i, day in enumerate(d.get("time", [])):
        days.append({
            "date": day,
            "tmax_c": d["temperature_2m_max"][i],
            "tmin_c": d["temperature_2m_min"][i],
            "rain_mm": d["precipitation_sum"][i] or 0.0,
            "rain_prob": d["precipitation_probability_max"][i] or 0,
            "et0_mm": d["et0_fao_evapotranspiration"][i],
            "code": d["weather_code"][i],
        })
    return {
        "source": "open-meteo",
        "observed_at": cur.get("time"),            # local time of the reading (updated every 15 min)
        "timezone": raw.get("timezone"),
        "current": {
            "temperature_c": cur.get("temperature_2m"),
            "feels_like_c": cur.get("apparent_temperature"),
            "humidity_pct": cur.get("relative_humidity_2m"),
            "rain_now_mm": cur.get("precipitation"),
            "cloud_pct": cur.get("cloud_cover"),
            "wind_kmh": cur.get("wind_speed_10m"),
            "code": cur.get("weather_code"),
            "is_day": cur.get("is_day"),
        },
        "hourly": hours,
        "daily": days,
    }


async def get_forecast(lat: float, lng: float) -> dict[str, Any] | None:
    """Normalised 7-day forecast, or None when the weather service is unreachable."""
    key = (round(lat, 2), round(lng, 2))
    hit = _cache.get(key)
    if hit and time.time() - hit[0] < settings.weather_cache_minutes * 60:
        return hit[1]
    params = {
        "latitude": lat,
        "longitude": lng,
        "current": CURRENT,
        "hourly": HOURLY,
        "forecast_hours": 12,
        "daily": DAILY,
        "timezone": "auto",
        "forecast_days": 7,
    }
    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            resp = await client.get(settings.weather_api_base, params=params)
            resp.raise_for_status()
            result = _normalise(resp.json())
    except Exception as exc:  # network down, API change, etc.
        log.warning("Weather unavailable for %s: %s", key, exc)
        return None
    result["fetched_at"] = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
    _cache[key] = (time.time(), result)
    return result


def engine_inputs(forecast: dict[str, Any] | None) -> dict[str, Any]:
    """Pick the values the water engine needs from a normalised forecast."""
    if not forecast or not forecast.get("daily"):
        return {"et0_mm": None, "forecast": [], "tmax_c": None}
    today = forecast["daily"][0]
    return {
        "et0_mm": today.get("et0_mm"),
        "forecast": [{"rain_mm": d["rain_mm"], "rain_prob": d["rain_prob"]} for d in forecast["daily"]],
        "tmax_c": today.get("tmax_c"),
    }
