# FarmWater 360 — Smart Farmer Water Management

**Right water · Right time · Healthy crop · Happy farmer**

FarmWater 360 helps farmers decide **how much water** a field needs and **when** to
irrigate, from field area, crop, growth stage, soil, irrigation method and live
weather. It is software-only: the farmer switches the motor on by hand, the app times
the run and reminds them (and their family, by app or voice call) to switch it off.

Flow: **Welcome → Register → Map → Crop → Water → Weather → Irrigation → Family/IVR**
(details in [docs/WORKFLOW.md](docs/WORKFLOW.md)).

## Project structure

```
.
├── app/                    Mobile UI (HTML/CSS/JS) - runs in the Android app and any browser
│   ├── index.html
│   ├── css/app.css         Responsive styles (phones 320px+ → tablets → desktop)
│   ├── assets/mascot.png   Animated mascot
│   ├── vendor/leaflet/     Map library (bundled for offline use)
│   └── js/
│       ├── config.js       Backend URL (apiBase)
│       ├── core/           icons (SVG), i18n (ta/en/kn/ml), store (offline), api + sync, router, ui, mascot
│       ├── services/       engine (water calc), geo (GPS/area), weather, notify, irrigation (timer + IVR sim)
│       ├── screens/        welcome, register, field, crop, water, weather, irrigation, family, home
│       └── data/           agronomy.js (generated from shared/agronomy.json)
├── backend/                FastAPI cloud backend
│   ├── app/
│   │   ├── main.py         App + static hosting of /app
│   │   ├── routers/        auth, fields, reference, water (weather/irrigation), family (IVR), sync
│   │   ├── services/       water_engine, weather_service, ivr_service, notification_service, scheduler
│   │   ├── models.py, schemas.py, security.py, database.py, config.py, agronomy.py
│   ├── database/schema.sql Supabase PostgreSQL + PostGIS schema
│   ├── tests/              API flow + JS/Python engine parity tests
│   └── requirements.txt
├── shared/agronomy.json    Crops, stages (Kc, roots, ponding), soils, methods, districts - one source of truth
├── android/                Android shell (Java, no dependencies): WebView, GPS permission,
│                           notifications, AlarmManager reminders, text-to-speech
├── scripts/
│   ├── build_apk.ps1       Offline APK build → dist/FarmWater360.apk
│   └── gen_agronomy_js.py  Regenerates app/js/data/agronomy.js
├── docs/                   WORKFLOW.md, ARCHITECTURE.md (API, DB, engine), PRODUCT_BLUEPRINT.md, design/
├── archive/prototype-v1/   Previous prototype (kept for reference, not used)
├── render.yaml             One-click Render deployment
└── .env.example
```

## Run it

**Backend + app in the browser**

```bash
cd backend
pip install -r requirements-dev.txt
uvicorn app.main:app --reload
# App:      http://localhost:8000
# API docs: http://localhost:8000/docs
```

Open the app at a phone size in the browser dev tools (or on a phone on the same
Wi-Fi via `http://<pc-ip>:8000`). Live location needs `localhost` or HTTPS.

**Android APK**

```powershell
powershell -ExecutionPolicy Bypass -File scripts\build_apk.ps1   # → dist\FarmWater360.apk
```

Or open `android/` in Android Studio (Gradle uses `/app` directly as the asset folder).
To connect the phone to your cloud backend, set `apiBase` in `app/js/config.js`
before building, or enter the server address in the app under **Profile → Cloud server**.
Without a server the app works fully on the phone (offline mode).

**Tests**

```bash
cd backend && python -m pytest -q
```

## Deploy (demo, free tiers)

1. **Supabase:** create a project, run `backend/database/schema.sql` in the SQL editor.
2. **Render:** *New → Blueprint* from this repo (`render.yaml`); set `DATABASE_URL`
   to the Supabase connection string.
3. Put the Render URL (`https://…onrender.com/api`) in `app/js/config.js` and rebuild the APK.
4. Real voice calls (optional): `IVR_PROVIDER=twilio`, `TWILIO_*`, `PUBLIC_BASE_URL`.

## Data sources

FAO-56 crop coefficients and depletion fractions, TNAU water-management guidance
(paddy ponding depths, critical stages), TNAU/Agrisnet district soil classes,
Open-Meteo forecast with FAO Penman-Monteith ET0, Esri/OpenStreetMap map tiles.
Recommendations are estimates for decision support.

## Windows app (.exe)

The same app, packaged for Windows with Electron (`desktop/`). It uses the cloud server set in
`app/js/config.js`, so accounts and data are shared with the Android app.

```bash
cd desktop
npm install
npm run dist     # -> dist/windows/UzhavanNeervalam-<version>-portable.exe and -setup.exe
```

The .exe is not code-signed, so Windows SmartScreen shows "Windows protected your PC" the first
time: click **More info → Run anyway**. Voice questions in the Ask tab need the typed box on
Windows (speech recognition is not available in Electron); everything else works.
