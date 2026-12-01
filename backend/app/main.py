"""FarmWater 360 API (FastAPI).

Run locally:   cd backend && uvicorn app.main:app --reload
Open:          http://localhost:8000        (mobile UI in the browser)
               http://localhost:8000/docs   (interactive API docs)
"""
from __future__ import annotations

import asyncio
import contextlib
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from . import models  # noqa: F401  (registers tables)
from .config import settings
from .database import Base, engine
from .routers import auth, family, fields, reference, sync, water
from .services import ivr_service, scheduler, sms_service

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(name)s %(levelname)s %(message)s")


def _add_missing_columns() -> None:
    """Tiny forward-only migration for columns added after a database was created."""
    from sqlalchemy import inspect, text
    have = {c["name"] for c in inspect(engine).get_columns("ivr_calls")}
    if "error" not in have:
        with engine.begin() as conn:
            conn.execute(text("ALTER TABLE ivr_calls ADD COLUMN error TEXT"))


@asynccontextmanager
async def lifespan(_: FastAPI):
    Base.metadata.create_all(engine)
    _add_missing_columns()
    task = asyncio.create_task(scheduler.run_forever()) if settings.scheduler_enabled else None
    yield
    if task:
        task.cancel()
        with contextlib.suppress(asyncio.CancelledError):
            await task


app = FastAPI(
    title="FarmWater 360 API",
    version="2.0.0",
    description="Crop water requirement, weather-aware irrigation planning, irrigation timer, "
                "family monitoring and IVR reminders for farmers.",
    lifespan=lifespan,
)
app.add_middleware(CORSMiddleware, allow_origins=settings.cors_origins, allow_methods=["*"], allow_headers=["*"])

for r in (auth.router, fields.router, reference.router, water.router, family.router, sync.router):
    app.include_router(r, prefix="/api")


@app.get("/api/health", tags=["System"])
def health() -> dict:
    return {"status": "ok", "ivr_provider": settings.ivr_provider, "ivr": ivr_service.status(), "sms": sms_service.status(),
            "database": engine.dialect.name}


if settings.serve_app and settings.app_dir.is_dir():
    app.mount("/", StaticFiles(directory=settings.app_dir, html=True), name="app")
