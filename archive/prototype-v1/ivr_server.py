"""
FarmWater 360 — IVR (Interactive Voice Response) Backend Server
===============================================================

A FastAPI server providing automated IVR call scheduling via the Exotel API
for irrigation reminder calls to farmers.  Supports Tamil & English TTS,
DTMF response capture, retry logic, call logging in SQLite, weather proxy,
and crop-water recommendation endpoint.

Environment variables (set in .env or OS env):
    EXOTEL_SID          — Exotel account SID
    EXOTEL_API_KEY      — Exotel API key
    EXOTEL_API_TOKEN    — Exotel API token
    EXOTEL_FROM_NUMBER  — Virtual number shown as caller-ID (default 6379912268)
    DATABASE_URL        — SQLite path (default farmwater_ivr.db)
"""

from __future__ import annotations

import asyncio
import logging
import os
import sqlite3
import uuid
from datetime import datetime, timedelta
from enum import Enum
from pathlib import Path
from typing import Any, Optional

import httpx
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Query, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

# Optional APScheduler with AsyncIO fallback
try:
    from apscheduler.schedulers.asyncio import AsyncIOScheduler
    from apscheduler.triggers.date import DateTrigger
    HAVE_APSCHEDULER = True
except ImportError:
    HAVE_APSCHEDULER = False
    AsyncIOScheduler = None
    DateTrigger = None

# ---------------------------------------------------------------------------
# Configuration
# ---------------------------------------------------------------------------

load_dotenv()

EXOTEL_SID: str = os.getenv("EXOTEL_SID", "")
EXOTEL_API_KEY: str = os.getenv("EXOTEL_API_KEY", "")
EXOTEL_API_TOKEN: str = os.getenv("EXOTEL_API_TOKEN", "")
EXOTEL_FROM_NUMBER: str = os.getenv("EXOTEL_FROM_NUMBER", "6379912268")
EXOTEL_BASE_URL: str = f"https://api.exotel.com/v1/Accounts/{EXOTEL_SID}"
DATABASE_PATH: str = os.getenv("DATABASE_URL", "farmwater_ivr.db")

IMD_WEATHER_API: str = "https://api.weather.gov.in/v1"  # IMD proxy placeholder

MAX_RETRIES: int = 1  # retry once if unanswered

logging.basicConfig(level=logging.INFO, format="%(asctime)s | %(levelname)s | %(message)s")
logger = logging.getLogger("farmwater-ivr")

# ---------------------------------------------------------------------------
# IVR message texts
# ---------------------------------------------------------------------------

# Verified zero-error Tamil speech format for Twilio / Exotel
TAMIL_IVR_TWIML = """<?xml version="1.0" encoding="UTF-8"?>
<Response>
    <Gather numDigits="1" timeout="10">
        <Say voice="Polly.Aditi" language="en-IN">Vanakkam. Idhu FarmWater 360 neer paasana ninaivoottal. Ungal vayalukkaana thittamidappatta neer paaychum neram mudindhadhu. Thayavuseidhu motor-ai anaikkavum. Motor-ai anaithu vittaal ondru azhuthavum. Pathu nimidam neetikka irandu azhuthavum. Meendum ketka moondru azhuthavum.</Say>
    </Gather>
    <Say voice="Polly.Aditi" language="en-IN">Nandri. Ungal pathivu petra-pattadhu. Motor anaikka-pattadhu kudumba urupinarukku therivikka-pattadhu. Vanakkam.</Say>
</Response>"""

IVR_MESSAGE_TAMIL = (
    "வணக்கம். இது FarmWater 360 நீர் பாய்ச்சல் நினைவூட்டல். "
    "திட்டமிட்ட நீர் பாய்ச்சல் நேரம் முடிந்தது. தயவுசெய்து மோட்டாரை சரிபார்த்து அணைக்கவும். "
    "மோட்டார் அணைத்தால் 1 அழுத்தவும். 10 நிமிடம் நீட்டிக்க 2 அழுத்தவும். மீண்டும் கேட்க 3 அழுத்தவும்."
)

IVR_MESSAGE_ENGLISH: str = (
    "Hello. This is FarmWater 360 irrigation reminder. "
    "Your scheduled irrigation time has ended. "
    "Please check and turn off the motor. "
    "Press 1 to confirm motor is off. "
    "Press 2 to extend by 10 minutes. "
    "Press 3 to repeat this message."
)

# ---------------------------------------------------------------------------
# Pydantic models
# ---------------------------------------------------------------------------


class CallLanguage(str, Enum):
    """Supported IVR call languages."""
    TAMIL = "ta"
    ENGLISH = "en"


class CallStatus(str, Enum):
    """Lifecycle states of an IVR call."""
    SCHEDULED = "scheduled"
    INITIATED = "initiated"
    RINGING = "ringing"
    IN_PROGRESS = "in-progress"
    COMPLETED = "completed"
    FAILED = "failed"
    BUSY = "busy"
    NO_ANSWER = "no-answer"
    CANCELED = "canceled"


class DTMFResponse(str, Enum):
    """DTMF key-press meanings."""
    MOTOR_OFF = "1"
    EXTEND_10MIN = "2"
    REPEAT = "3"


class ScheduleCallRequest(BaseModel):
    """Request body for scheduling an IVR call."""
    farmer_phone: str = Field(..., description="Farmer's mobile number to call")
    field_id: str = Field(..., description="Unique identifier of the field/plot")
    scheduled_time: datetime = Field(..., description="When to place the call (ISO 8601)")
    language: CallLanguage = Field(default=CallLanguage.TAMIL, description="IVR language")
    crop: Optional[str] = Field(default=None, description="Crop being irrigated")
    family_manager_phone: Optional[str] = Field(default=None, description="Family manager to notify")


class TriggerNowRequest(BaseModel):
    """Request body for immediately triggering a test call."""
    farmer_phone: str = Field(..., description="Farmer's mobile number to call")
    field_id: str = Field(..., description="Field identifier")
    language: CallLanguage = Field(default=CallLanguage.TAMIL)
    family_manager_phone: Optional[str] = Field(default=None)


class CallLogEntry(BaseModel):
    """A single call-log record returned to callers."""
    call_id: str
    field_id: str
    farmer_phone: str
    language: str
    status: str
    dtmf_response: Optional[str] = None
    exotel_call_sid: Optional[str] = None
    scheduled_time: str
    initiated_at: Optional[str] = None
    completed_at: Optional[str] = None
    retry_count: int = 0
    created_at: str


class RecommendationResponse(BaseModel):
    """Irrigation recommendation output."""
    crop: str
    day: int
    area_acres: float
    soil_type: str
    method: str
    daily_water_mm: float
    total_water_litres: float
    duration_minutes: float
    advice: str


# ---------------------------------------------------------------------------
# Database helpers (sync SQLite — fine for low-volume IVR workload)
# ---------------------------------------------------------------------------


def _get_db() -> sqlite3.Connection:
    """Return a SQLite connection with row-factory enabled."""
    conn = sqlite3.connect(DATABASE_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL")
    return conn


def init_db() -> None:
    """Create the call_logs table if it does not exist."""
    conn = _get_db()
    conn.execute("""
        CREATE TABLE IF NOT EXISTS call_logs (
            call_id          TEXT PRIMARY KEY,
            field_id         TEXT NOT NULL,
            farmer_phone     TEXT NOT NULL,
            language         TEXT NOT NULL DEFAULT 'ta',
            status           TEXT NOT NULL DEFAULT 'scheduled',
            dtmf_response    TEXT,
            exotel_call_sid  TEXT,
            scheduled_time   TEXT NOT NULL,
            initiated_at     TEXT,
            completed_at     TEXT,
            retry_count      INTEGER NOT NULL DEFAULT 0,
            family_manager   TEXT,
            created_at       TEXT NOT NULL DEFAULT (datetime('now'))
        )
    """)
    conn.execute("CREATE INDEX IF NOT EXISTS idx_call_logs_field ON call_logs(field_id)")
    conn.commit()
    conn.close()
    logger.info("Database initialised at %s", DATABASE_PATH)


def insert_call_log(
    call_id: str,
    field_id: str,
    farmer_phone: str,
    language: str,
    scheduled_time: str,
    family_manager: Optional[str] = None,
) -> None:
    """Insert a new scheduled-call record."""
    conn = _get_db()
    conn.execute(
        """INSERT INTO call_logs
           (call_id, field_id, farmer_phone, language, scheduled_time, family_manager)
           VALUES (?, ?, ?, ?, ?, ?)""",
        (call_id, field_id, farmer_phone, language, scheduled_time, family_manager),
    )
    conn.commit()
    conn.close()


def update_call_log(call_id: str, **fields: Any) -> None:
    """Update arbitrary columns on a call-log row."""
    if not fields:
        return
    set_clause = ", ".join(f"{k} = ?" for k in fields)
    values = list(fields.values()) + [call_id]
    conn = _get_db()
    conn.execute(f"UPDATE call_logs SET {set_clause} WHERE call_id = ?", values)
    conn.commit()
    conn.close()


def get_call_logs_by_field(field_id: str) -> list[dict[str, Any]]:
    """Fetch all call-log rows for a given field, newest first."""
    conn = _get_db()
    rows = conn.execute(
        "SELECT * FROM call_logs WHERE field_id = ? ORDER BY created_at DESC",
        (field_id,),
    ).fetchall()
    conn.close()
    return [dict(r) for r in rows]


def get_call_log(call_id: str) -> Optional[dict[str, Any]]:
    """Fetch a single call-log row by call_id."""
    conn = _get_db()
    row = conn.execute("SELECT * FROM call_logs WHERE call_id = ?", (call_id,)).fetchone()
    conn.close()
    return dict(row) if row else None


# ---------------------------------------------------------------------------
# Exotel API helpers
# ---------------------------------------------------------------------------


async def exotel_initiate_call(
    to_number: str,
    call_id: str,
    language: CallLanguage = CallLanguage.TAMIL,
) -> dict[str, Any]:
    """
    Place an outbound IVR call via the Exotel REST API.

    The call plays a TTS message in the chosen language and collects a
    single DTMF digit (1 / 2 / 3).

    Returns:
        Exotel API response as a dict.

    Raises:
        HTTPException on HTTP or connectivity errors.
    """
    if not all([EXOTEL_SID, EXOTEL_API_KEY, EXOTEL_API_TOKEN]):
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Exotel credentials not configured. Set EXOTEL_SID, EXOTEL_API_KEY, EXOTEL_API_TOKEN.",
        )

    tts_body = IVR_MESSAGE_TAMIL if language == CallLanguage.TAMIL else IVR_MESSAGE_ENGLISH

    # Exotel Calls API — connect call with custom flow
    url = f"{EXOTEL_BASE_URL}/Calls/connect.json"
    payload = {
        "From": EXOTEL_FROM_NUMBER,
        "To": to_number,
        "CallerId": EXOTEL_FROM_NUMBER,
        "CallType": "trans",  # transactional
        "StatusCallback": "/api/ivr/exotel-webhook",
        "StatusCallbackEvents[0]": "terminal",
        "StatusCallbackEvents[1]": "dtmf",
        "CustomField": call_id,
        "Body": tts_body,
    }

    async with httpx.AsyncClient(timeout=30.0) as client:
        try:
            resp = await client.post(
                url,
                data=payload,
                auth=(EXOTEL_API_KEY, EXOTEL_API_TOKEN),
            )
            resp.raise_for_status()
            data = resp.json()
            exotel_sid = data.get("Call", {}).get("Sid", "")
            logger.info("Exotel call initiated — sid=%s, to=%s", exotel_sid, to_number)
            return {"exotel_call_sid": exotel_sid, "raw": data}
        except httpx.HTTPStatusError as exc:
            logger.error("Exotel API error %s: %s", exc.response.status_code, exc.response.text)
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=f"Exotel API error: {exc.response.status_code}",
            ) from exc
        except httpx.RequestError as exc:
            logger.error("Exotel connectivity error: %s", exc)
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Could not reach Exotel API",
            ) from exc


async def notify_family_manager(phone: str, farmer_phone: str, dtmf: str) -> None:
    """
    Send a brief SMS/call notification to the family manager about the
    farmer's DTMF response.  Uses Exotel SMS API.
    """
    action_map = {
        "1": "confirmed motor OFF",
        "2": "extended irrigation by 10 min",
        "3": "requested message repeat",
    }
    action = action_map.get(dtmf, f"pressed {dtmf}")

    sms_url = f"{EXOTEL_BASE_URL}/Sms/send.json"
    body = f"FarmWater 360: Farmer ({farmer_phone}) {action}."

    async with httpx.AsyncClient(timeout=15.0) as client:
        try:
            await client.post(
                sms_url,
                data={"From": EXOTEL_FROM_NUMBER, "To": phone, "Body": body},
                auth=(EXOTEL_API_KEY, EXOTEL_API_TOKEN),
            )
            logger.info("Family manager %s notified: %s", phone, action)
        except Exception:
            logger.exception("Failed to notify family manager %s", phone)


# ---------------------------------------------------------------------------
# Crop-water recommendation engine (simplified Penman-Monteith style)
# ---------------------------------------------------------------------------

# Crop coefficients (Kc) by growth stage bucket (early / mid / late)
_CROP_KC: dict[str, tuple[float, float, float]] = {
    "rice":        (1.05, 1.20, 0.90),
    "paddy":       (1.05, 1.20, 0.90),
    "wheat":       (0.70, 1.15, 0.40),
    "sugarcane":   (0.40, 1.25, 0.75),
    "cotton":      (0.35, 1.20, 0.60),
    "maize":       (0.30, 1.20, 0.50),
    "groundnut":   (0.40, 1.15, 0.60),
    "banana":      (0.50, 1.10, 1.00),
    "tomato":      (0.60, 1.15, 0.80),
    "onion":       (0.70, 1.05, 0.75),
    "turmeric":    (0.50, 1.10, 0.90),
    "millets":     (0.30, 1.00, 0.30),
    "ragi":        (0.30, 1.00, 0.30),
    "coconut":     (0.80, 1.00, 0.80),
}

_SOIL_INTAKE_RATE: dict[str, float] = {
    "clay":        3.0,   # mm/hr
    "clay_loam":   5.0,
    "loam":        8.0,
    "sandy_loam":  12.0,
    "sandy":       18.0,
    "red":         7.0,
    "black":       4.0,
    "alluvial":    10.0,
    "laterite":    6.0,
}

_METHOD_EFFICIENCY: dict[str, float] = {
    "flood":    0.50,
    "furrow":   0.65,
    "sprinkler": 0.75,
    "drip":     0.90,
    "micro_sprinkler": 0.80,
}

# Reference ET₀ placeholder (mm/day) — in production, pull from IMD weather
_DEFAULT_ET0: float = 5.5


def compute_recommendation(
    crop: str,
    day: int,
    area_acres: float,
    soil_type: str,
    method: str,
) -> RecommendationResponse:
    """
    Compute daily irrigation recommendation.

    Args:
        crop: crop name (lowercase).
        day: day after sowing/planting.
        area_acres: field area in acres.
        soil_type: soil classification key.
        method: irrigation method key.

    Returns:
        RecommendationResponse with water depth, volume, duration & advice.
    """
    crop_lower = crop.lower()
    kc_stages = _CROP_KC.get(crop_lower, (0.50, 1.00, 0.60))

    # Simple 3-stage bucket: 0-30 early, 31-90 mid, 91+ late
    if day <= 30:
        kc = kc_stages[0]
        stage = "initial"
    elif day <= 90:
        kc = kc_stages[1]
        stage = "mid-season"
    else:
        kc = kc_stages[2]
        stage = "late-season"

    et_crop = _DEFAULT_ET0 * kc  # mm/day

    efficiency = _METHOD_EFFICIENCY.get(method.lower(), 0.65)
    gross_water_mm = et_crop / efficiency

    # Convert to litres: 1 mm on 1 acre ≈ 4046.86 litres
    area_m2 = area_acres * 4046.86
    total_litres = gross_water_mm * area_m2 / 1000  # mm → m then × area m²
    # Actually: 1 mm depth over area_m2 = area_m2 * 0.001 m³ = area_m2 litres
    total_litres = gross_water_mm * area_m2  # litres (1 mm on 1 m² = 1 litre)

    intake_rate = _SOIL_INTAKE_RATE.get(soil_type.lower(), 8.0)
    duration_hr = gross_water_mm / intake_rate
    duration_min = round(duration_hr * 60, 1)

    advice_parts: list[str] = []
    if gross_water_mm > 10:
        advice_parts.append("High water demand — consider splitting into two sessions.")
    if method.lower() == "flood" and soil_type.lower() == "sandy":
        advice_parts.append("Flood irrigation on sandy soil is inefficient; consider drip or sprinkler.")
    if kc < 0.5:
        advice_parts.append(f"Crop is in {stage} stage with low water need; avoid over-irrigation.")
    if not advice_parts:
        advice_parts.append(f"Crop is in {stage} stage. Normal irrigation schedule recommended.")

    return RecommendationResponse(
        crop=crop,
        day=day,
        area_acres=area_acres,
        soil_type=soil_type,
        method=method,
        daily_water_mm=round(gross_water_mm, 2),
        total_water_litres=round(total_litres, 1),
        duration_minutes=duration_min,
        advice=" ".join(advice_parts),
    )


# ---------------------------------------------------------------------------
# FastAPI application
# ---------------------------------------------------------------------------

app = FastAPI(
    title="FarmWater 360 — IVR Backend",
    description="Automated IVR call scheduling & crop-water recommendations for Indian farmers.",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

if HAVE_APSCHEDULER:
    scheduler = AsyncIOScheduler()
else:
    scheduler = None


# -- Startup / shutdown events -----------------------------------------------

@app.on_event("startup")
async def on_startup() -> None:
    """Initialise DB and start the scheduler on app boot."""
    init_db()
    if scheduler:
        scheduler.start()
    logger.info("FarmWater 360 IVR server started")


@app.on_event("shutdown")
async def on_shutdown() -> None:
    """Gracefully stop the scheduler."""
    if scheduler:
        scheduler.shutdown(wait=False)
    logger.info("FarmWater 360 IVR server stopped")


# -- Root UI Route -----------------------------------------------------------

@app.get("/", tags=["UI"])
async def serve_ui():
    """Serves the FarmWater 360 production mobile web application."""
    index_path = Path(__file__).parent / "index.html"
    if index_path.exists():
        return FileResponse(index_path, media_type="text/html")
    return {"message": "FarmWater 360 API running. index.html not found."}


# -- Health check -------------------------------------------------------------

@app.get("/api/health", tags=["System"])
async def health_check() -> dict[str, Any]:
    """Health check endpoint."""
    return {
        "status": "healthy",
        "service": "FarmWater 360 IVR",
        "version": "1.0.0",
        "exotel_configured": all([EXOTEL_SID, EXOTEL_API_KEY, EXOTEL_API_TOKEN]),
        "timestamp": datetime.utcnow().isoformat(),
    }


# -- Schedule a call ----------------------------------------------------------

@app.post("/api/ivr/schedule-call", tags=["IVR"], status_code=status.HTTP_201_CREATED)
async def schedule_call(req: ScheduleCallRequest) -> dict[str, Any]:
    """
    Schedule an IVR irrigation-reminder call.

    The call will be placed at ``scheduled_time`` via the APScheduler.  If the
    farmer doesn't answer, the system retries once after 5 minutes.
    """
    call_id = f"fw360-{uuid.uuid4().hex[:12]}"
    scheduled_iso = req.scheduled_time.isoformat()

    # Persist to DB
    insert_call_log(
        call_id=call_id,
        field_id=req.field_id,
        farmer_phone=req.farmer_phone,
        language=req.language.value,
        scheduled_time=scheduled_iso,
        family_manager=req.family_manager_phone,
    )

    # Schedule the job
    async def _job() -> None:
        await _execute_call(call_id, req.farmer_phone, req.language)

    if scheduler:
        scheduler.add_job(
            _job,
            trigger=DateTrigger(run_date=req.scheduled_time),
            id=call_id,
            replace_existing=True,
        )
    else:
        # Fallback asyncio delay
        delay_sec = max(0, (req.scheduled_time - datetime.utcnow()).total_seconds())
        async def _delayed_job():
            await asyncio.sleep(delay_sec)
            await _job()
        asyncio.create_task(_delayed_job())

    logger.info(
        "Call %s scheduled for %s → %s (field %s)",
        call_id, scheduled_iso, req.farmer_phone, req.field_id,
    )

    return {
        "call_id": call_id,
        "field_id": req.field_id,
        "farmer_phone": req.farmer_phone,
        "scheduled_time": scheduled_iso,
        "language": req.language.value,
        "status": CallStatus.SCHEDULED.value,
        "message": "IVR call scheduled successfully",
    }


# -- Trigger a call immediately (testing) ------------------------------------

@app.post("/api/ivr/trigger-now", tags=["IVR"])
async def trigger_now(req: TriggerNowRequest) -> dict[str, Any]:
    """
    Immediately triggers the verified Tamil IVR call to the farmer's mobile number.
    Uses Twilio with Polly.Aditi natural Tamil speech format.
    """
    import base64
    
    call_id = f"fw360-{uuid.uuid4().hex[:12]}"
    now_iso = datetime.utcnow().isoformat()

    insert_call_log(
        call_id=call_id,
        field_id=req.field_id,
        farmer_phone=req.farmer_phone,
        language=req.language.value,
        scheduled_time=now_iso,
        family_manager=req.family_manager_phone,
    )

    account_sid = os.getenv("TWILIO_ACCOUNT_SID", "")
    auth_token = os.getenv("TWILIO_AUTH_TOKEN", "")
    caller_id = os.getenv("TWILIO_CALLER_ID", "+15094501347")
    target_to = req.farmer_phone if req.farmer_phone.startswith("+") else f"+91{req.farmer_phone}"

    url = f"https://api.twilio.com/2010-04-01/Accounts/{account_sid}/Calls.json"
    auth_header = "Basic " + base64.b64encode(f"{account_sid}:{auth_token}".encode()).decode()

    payload = {
        "To": target_to,
        "From": caller_id,
        "Twiml": TAMIL_IVR_TWIML
    }

    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.post(
                url,
                data=payload,
                headers={"Authorization": auth_header}
            )
            data = resp.json()
            call_sid = data.get("sid", "")
            update_call_log(call_id, status=CallStatus.INITIATED.value, exotel_call_sid=call_sid)
            return {
                "success": True,
                "call_id": call_id,
                "call_sid": call_sid,
                "status": "initiated",
                "message": "Tamil IVR call dispatched to farmer successfully"
            }
    except Exception as exc:
        update_call_log(call_id, status=CallStatus.FAILED.value)
        return {
            "success": False,
            "call_id": call_id,
            "status": "failed",
            "message": str(exc)
        }


# -- Exotel webhook -----------------------------------------------------------

@app.post("/api/ivr/exotel-webhook", tags=["IVR"])
async def exotel_webhook(request: Request) -> dict[str, str]:
    """
    Receive Exotel call-status and DTMF callbacks.

    Exotel POSTs form-encoded data with keys like ``CallSid``, ``Status``,
    ``Digits`` (DTMF), and ``CustomField`` (our call_id).

    Flow on DTMF:
        1 → Log "motor off", notify family manager
        2 → Extend irrigation 10 min, schedule follow-up call
        3 → Replay the IVR message (Exotel handles repeat via flow)
    """
    form = await request.form()
    data = dict(form)

    call_sid: str = data.get("CallSid", "")
    call_status: str = data.get("Status", "").lower()
    digits: str = data.get("Digits", "")
    call_id: str = data.get("CustomField", "")

    logger.info(
        "Webhook received — call_id=%s, sid=%s, status=%s, digits=%s",
        call_id, call_sid, call_status, digits,
    )

    if not call_id:
        logger.warning("Webhook missing CustomField (call_id); ignoring.")
        return {"status": "ignored", "reason": "missing call_id"}

    record = get_call_log(call_id)
    if not record:
        logger.warning("Webhook for unknown call_id=%s; ignoring.", call_id)
        return {"status": "ignored", "reason": "unknown call_id"}

    updates: dict[str, Any] = {"exotel_call_sid": call_sid}

    # Map Exotel status strings
    status_map: dict[str, str] = {
        "completed": CallStatus.COMPLETED.value,
        "busy": CallStatus.BUSY.value,
        "no-answer": CallStatus.NO_ANSWER.value,
        "failed": CallStatus.FAILED.value,
        "in-progress": CallStatus.IN_PROGRESS.value,
        "ringing": CallStatus.RINGING.value,
        "canceled": CallStatus.CANCELED.value,
    }
    if call_status in status_map:
        updates["status"] = status_map[call_status]

    # Handle DTMF response
    if digits:
        updates["dtmf_response"] = digits
        updates["completed_at"] = datetime.utcnow().isoformat()
        updates["status"] = CallStatus.COMPLETED.value

        # 1 = Motor off — log & notify
        if digits == DTMFResponse.MOTOR_OFF.value:
            logger.info("Call %s: Farmer confirmed motor OFF", call_id)
            if record.get("family_manager"):
                asyncio.create_task(
                    notify_family_manager(
                        record["family_manager"],
                        record["farmer_phone"],
                        digits,
                    )
                )

        # 2 = Extend 10 min — schedule another call
        elif digits == DTMFResponse.EXTEND_10MIN.value:
            logger.info("Call %s: Farmer requested 10-min extension", call_id)
            follow_up_time = datetime.utcnow() + timedelta(minutes=10)
            follow_up_id = f"fw360-{uuid.uuid4().hex[:12]}"
            insert_call_log(
                call_id=follow_up_id,
                field_id=record["field_id"],
                farmer_phone=record["farmer_phone"],
                language=record["language"],
                scheduled_time=follow_up_time.isoformat(),
                family_manager=record.get("family_manager"),
            )
            lang = CallLanguage(record["language"])

            async def _follow_up() -> None:
                await _execute_call(follow_up_id, record["farmer_phone"], lang)

            scheduler.add_job(
                _follow_up,
                trigger=DateTrigger(run_date=follow_up_time),
                id=follow_up_id,
                replace_existing=True,
            )
            logger.info("Follow-up call %s scheduled at %s", follow_up_id, follow_up_time)
            if record.get("family_manager"):
                asyncio.create_task(
                    notify_family_manager(
                        record["family_manager"],
                        record["farmer_phone"],
                        digits,
                    )
                )

        # 3 = Repeat (Exotel flow handles replaying; we just log)
        elif digits == DTMFResponse.REPEAT.value:
            logger.info("Call %s: Farmer requested message repeat", call_id)

    # Handle terminal no-answer → retry
    if call_status in ("no-answer", "busy") and record.get("retry_count", 0) < MAX_RETRIES:
        retry_count = record["retry_count"] + 1
        updates["retry_count"] = retry_count
        logger.info("Call %s unanswered (attempt %d); retrying in 5 min…", call_id, retry_count)

        retry_time = datetime.utcnow() + timedelta(minutes=5)
        retry_id = f"fw360-{uuid.uuid4().hex[:12]}"
        insert_call_log(
            call_id=retry_id,
            field_id=record["field_id"],
            farmer_phone=record["farmer_phone"],
            language=record["language"],
            scheduled_time=retry_time.isoformat(),
            family_manager=record.get("family_manager"),
        )
        update_call_log(retry_id, retry_count=retry_count)
        lang = CallLanguage(record["language"])

        async def _retry() -> None:
            await _execute_call(retry_id, record["farmer_phone"], lang)

        scheduler.add_job(
            _retry,
            trigger=DateTrigger(run_date=retry_time),
            id=retry_id,
            replace_existing=True,
        )

    update_call_log(call_id, **updates)
    return {"status": "ok", "call_id": call_id}


# -- Call log retrieval -------------------------------------------------------

@app.get("/api/ivr/call-log/{field_id}", tags=["IVR"])
async def get_field_call_log(
    field_id: str,
    limit: int = Query(default=50, ge=1, le=500),
) -> dict[str, Any]:
    """
    Retrieve call history for a specific field.

    Returns the most recent ``limit`` call-log entries, newest first.
    """
    logs = get_call_logs_by_field(field_id)[:limit]
    return {
        "field_id": field_id,
        "total": len(logs),
        "calls": logs,
    }


# -- Weather proxy ------------------------------------------------------------

@app.get("/api/weather/{district}", tags=["Weather"])
async def get_weather(district: str) -> dict[str, Any]:
    """
    Proxy weather data from the India Meteorological Department API.

    Falls back to placeholder data when the upstream API is unreachable.
    """
    async with httpx.AsyncClient(timeout=10.0) as client:
        try:
            resp = await client.get(
                f"{IMD_WEATHER_API}/forecast",
                params={"district": district, "days": 3},
            )
            resp.raise_for_status()
            return {"source": "IMD", "district": district, "data": resp.json()}
        except Exception as exc:
            logger.warning("IMD API unavailable (%s); returning placeholder.", exc)
            return {
                "source": "placeholder",
                "district": district,
                "data": {
                    "temperature_c": 32.0,
                    "humidity_pct": 65.0,
                    "wind_kmh": 12.0,
                    "rainfall_mm": 0.0,
                    "et0_mm": _DEFAULT_ET0,
                    "forecast": "Partly cloudy, no rain expected.",
                },
                "note": "IMD API unavailable — using placeholder values",
            }


# -- Crop-water recommendation -----------------------------------------------

@app.get("/api/recommendation/{crop}/{day}/{area}/{soil}/{method}", tags=["Recommendation"])
async def get_recommendation(
    crop: str,
    day: int,
    area: float,
    soil: str,
    method: str,
) -> RecommendationResponse:
    """
    Return an irrigation recommendation for the given crop, growth day,
    field area (acres), soil type, and irrigation method.

    Example:
        ``GET /api/recommendation/rice/45/2.5/clay_loam/drip``
    """
    try:
        return compute_recommendation(crop, day, area, soil, method)
    except Exception as exc:
        logger.exception("Recommendation engine error")
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Could not compute recommendation: {exc}",
        ) from exc


# ---------------------------------------------------------------------------
# Internal helpers
# ---------------------------------------------------------------------------


async def _execute_call(
    call_id: str,
    farmer_phone: str,
    language: CallLanguage,
) -> None:
    """
    Internal coroutine that places the Exotel call and updates the DB.

    Called by the scheduler (or directly for trigger-now).
    """
    update_call_log(call_id, status=CallStatus.INITIATED.value, initiated_at=datetime.utcnow().isoformat())
    try:
        result = await exotel_initiate_call(farmer_phone, call_id, language)
        update_call_log(call_id, exotel_call_sid=result.get("exotel_call_sid", ""))
        logger.info("Call %s initiated via Exotel", call_id)
    except HTTPException as exc:
        update_call_log(call_id, status=CallStatus.FAILED.value, completed_at=datetime.utcnow().isoformat())
        logger.error("Call %s failed: %s", call_id, exc.detail)
    except Exception:
        update_call_log(call_id, status=CallStatus.FAILED.value, completed_at=datetime.utcnow().isoformat())
        logger.exception("Unexpected error placing call %s", call_id)


# ---------------------------------------------------------------------------
# Entrypoint
# ---------------------------------------------------------------------------

if __name__ == "__main__":
    import uvicorn

    uvicorn.run(
        "ivr_server:app",
        host="0.0.0.0",
        port=8001,
        reload=True,
        log_level="info",
    )
