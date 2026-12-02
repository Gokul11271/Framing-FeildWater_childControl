"""Runtime configuration, read from environment variables (or a .env file)."""
from __future__ import annotations

import os
from pathlib import Path

from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parent.parent
REPO_ROOT = BACKEND_DIR.parent

load_dotenv(REPO_ROOT / ".env")
load_dotenv(BACKEND_DIR / ".env")


def _bool(name: str, default: bool) -> bool:
    return os.getenv(name, str(default)).strip().lower() in {"1", "true", "yes", "on"}


class Settings:
    # Database: SQLite for local dev, Supabase Postgres URL in the cloud.
    database_url: str = os.getenv("DATABASE_URL", f"sqlite:///{(BACKEND_DIR / 'farmwater.db').as_posix()}")

    # Shared agronomy dataset (same file the mobile app's offline engine is generated from).
    agronomy_path: Path = Path(os.getenv("AGRONOMY_PATH", str(REPO_ROOT / "shared" / "agronomy.json")))

    # Mobile UI served at "/" so the whole app can be tried in a browser.
    serve_app: bool = _bool("SERVE_APP", True)
    app_dir: Path = Path(os.getenv("APP_DIR", str(REPO_ROOT / "app")))

    cors_origins: list[str] = [o.strip() for o in os.getenv("CORS_ORIGINS", "*").split(",") if o.strip()]

    # Weather (Open-Meteo: free, no key, returns FAO-56 ET0).
    weather_api_base: str = os.getenv("WEATHER_API_BASE", "https://api.open-meteo.com/v1/forecast")
    weather_cache_minutes: int = int(os.getenv("WEATHER_CACHE_MINUTES", "10"))

    # IVR: "mock" (default, free) or "twilio".
    ivr_provider: str = os.getenv("IVR_PROVIDER", "mock").lower()
    twilio_account_sid: str = os.getenv("TWILIO_ACCOUNT_SID", "")
    twilio_auth_token: str = os.getenv("TWILIO_AUTH_TOKEN", "")
    twilio_from_number: str = os.getenv("TWILIO_FROM_NUMBER", "")
    # Render sets RENDER_EXTERNAL_URL automatically (e.g. https://farmwater360.onrender.com)
    public_base_url: str = (os.getenv("PUBLIC_BASE_URL") or os.getenv("RENDER_EXTERNAL_URL", "")).rstrip("/")
    # Tamil voice on Twilio: "transliterated" = Polly.Aditi reading romanised Tamil (proven to work);
    # "google" = native Google ta-IN voice reading Tamil script.
    ivr_tamil_voice: str = os.getenv("IVR_TAMIL_VOICE", "transliterated").lower()
    default_country_code: str = os.getenv("DEFAULT_COUNTRY_CODE", "+91")

    # Background scheduler tick (timer-end reminders and scheduled IVR calls).
    scheduler_enabled: bool = _bool("SCHEDULER_ENABLED", True)
    scheduler_interval_sec: int = int(os.getenv("SCHEDULER_INTERVAL_SEC", "20"))
    ivr_extend_minutes: int = int(os.getenv("IVR_EXTEND_MINUTES", "10"))
    # SMS uses the same provider/account as IVR unless set ("mock" or "twilio").
    sms_provider: str = os.getenv("SMS_PROVIDER", os.getenv("IVR_PROVIDER", "mock")).lower()
    # Free hosts (Render) sleep when idle; while irrigation runs the server pings itself so
    # the timer-end call/SMS still goes out. Uses RENDER_EXTERNAL_URL / PUBLIC_BASE_URL.
    keep_awake: bool = _bool("KEEP_AWAKE", True)

    # Voice assistant (Google Gemini free tier, key from aistudio.google.com)
    gemini_api_key: str = os.getenv("GEMINI_API_KEY", "")
    gemini_model: str = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite")
    assistant_daily_limit: int = int(os.getenv("ASSISTANT_DAILY_LIMIT", "30"))
    # Read-aloud audio made by Gemini (works on phones without a Tamil voice installed)
    gemini_tts_model: str = os.getenv("GEMINI_TTS_MODEL", "gemini-3.8-flash-lite-tts")
    gemini_tts_voice: str = os.getenv("GEMINI_TTS_VOICE", "Kore")


settings = Settings()
