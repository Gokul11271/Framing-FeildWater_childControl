# FarmWater 360 — User workflow

The app walks a new farmer through eight steps, in this order. After setup, the same
screens are reachable from the dashboard (Home · Fields · Plan · Family · Profile).

```mermaid
flowchart LR
  W[1 Welcome<br/>language] --> R[2 Register<br/>profile + GPS]
  R --> M[3 Map & Field<br/>boundary, acres, soil, pump]
  M --> C[4 Crop & Plan<br/>crop, date, stage, method]
  C --> WA[5 Water<br/>litres, run time, interval]
  WA --> WE[6 Weather<br/>forecast + decision]
  WE --> I[7 Irrigation<br/>timer, reminder]
  I --> F[8 Family / IVR<br/>monitoring, voice calls]
  F --> H((Home<br/>dashboard))
```

| # | Screen | What the farmer does | What the app does | Data / API |
|---|--------|---------------------|-------------------|------------|
| 1 | **Welcome** | Picks Tamil / English / Kannada / Malayalam, taps *Get Started* | Animated mascot greets them; whole UI switches language instantly | Stored on the phone |
| 2 | **Register** | Name, mobile, 4-digit PIN, *Use my current location*, district/village, reminder method (app or voice call), optional family member | Live GPS → nearest district + village (OpenStreetMap) | `POST /api/auth/register`, `POST /api/auth/login`, `GET/PUT /api/user/profile` |
| 3 | **Map & Field** | Sees satellite map at their live location, searches a village, taps the field corners (or *Add my position* while walking the boundary), names it, picks soil and pump HP | Live blue-dot location, geodesic area in acres, soil suggestion from district soil map, multiple fields | `POST /api/fields`, `GET /api/fields`, `PUT /api/fields/{id}` (boundary stored as GeoJSON → PostGIS) |
| 4 | **Crop & Plan** | Picks crop, variety, planting date (or stage manually), irrigation type | Growth stage computed from days since planting and kept current every day | `GET /api/crops`, `GET /api/crops/{id}/stages`, `POST /api/fields/{id}/crop` |
| 5 | **Water** | Reads the recommendation | FAO-56/TNAU engine: litres, motor run time, interval, water depth, waterlogging risk, advice | `POST /api/water/calculate` (falls back to the identical on-device engine when offline) |
| 6 | **Weather** | Checks forecast | 7-day forecast for the field; rain in the next 2 days adjusts the decision: **Irrigate / Irrigate less / Postpone / Skip** | `GET /api/weather/{field_id}`, `GET /api/weather/forecast/{field_id}`, `GET /api/irrigation/recommendation/{field_id}` |
| 7 | **Irrigation** | Switches the motor ON by hand, taps *Start Irrigation*; taps *Motor OFF* when done (+10 min if needed) | Countdown ring; at the end: alarm, system notification (even if the app is closed), IVR call to basic-phone users | `POST /api/irrigation/schedule`, `/start`, `/complete`, `GET /api/irrigation/history` |
| 8 | **Family / IVR** | Adds family members (app alerts or voice call, call language), previews the voice message, simulates a call | "What your family sees" live card, activity feed, call history | `GET/POST /api/family`, `GET /api/family/feed`, `POST /api/ivr/schedule`, `/call`, `/webhook`, `GET /api/ivr/history` |

## Irrigation timer and IVR (software-only, no motor control)

```mermaid
sequenceDiagram
  participant F as Farmer
  participant A as App
  participant S as Backend scheduler
  participant P as Basic phone (IVR)
  participant K as Family (app)
  F->>F: Switch motor ON
  F->>A: Start Irrigation (45 min)
  A->>S: sync session (planned end)
  S-->>K: "Irrigation started"
  Note over A: Countdown + AlarmManager reminder
  A->>F: Alarm + "Please switch OFF the motor"
  S->>P: Voice call in Tamil
  P->>S: Press 1 (motor off) / 2 (+10 min) / 3 (repeat)
  S-->>A: next sync: session completed / extended
  S-->>K: "Irrigation completed"
```

## Offline behaviour

Everything the farmer enters is saved on the phone first (local storage) and synced
with `POST /api/sync` whenever the internet is back. Without internet the farmer can
still see fields, crops, the last recommendation (calculated on the phone with the
same engine as the server), run the irrigation timer and get the reminder. Weather and
voice calls need connectivity; the app says so instead of failing.
