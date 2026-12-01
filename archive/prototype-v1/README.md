# Archived prototype (v1)

The first prototype, kept for reference only. Nothing here is used by the current
app, backend or build. Its replacements:

| Old file | Replaced by |
|----------|-------------|
| `index.html` (single 145 KB page with phone-frame mockups) | `app/` (responsive multi-screen UI) |
| `ivr_server.py`, `twilio_call_dispatcher.py`, `test_ivr_call.py` | `backend/app/` (FastAPI, IVR providers, scheduler) |
| `crop_water_engine.js`, `tn_gov_agronomy_data.py` | `shared/agronomy.json` + `water_engine.py` / `engine.js` |
| `android-kotlin/` (Room/Retrofit code that was never compiled) | `android/` Java shell |
| `*_verification_test.*` | `backend/tests/` |

Hardcoded Twilio credentials were removed from these copies. They remain in git
history, so rotate that Twilio auth token.
