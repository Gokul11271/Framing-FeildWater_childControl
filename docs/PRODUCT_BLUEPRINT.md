# FarmWater 360 — Product Blueprint & MVP Specification

**Product:** FarmWater 360 — Smart Farmer Water Management System  
**Primary launch market:** Tamil Nadu, India  
**Initial app languages:** English, Tamil, Kannada and Malayalam  
**Primary platform:** Native Android  
**Document status:** Research-backed product proposal; agronomy, data access and telecom integrations require pilot validation.

---

## 1. Product summary

FarmWater 360 is a field-level irrigation planning and family-assistance platform. It helps a farmer or remote family member decide **whether to irrigate, how much water to apply, when to irrigate, and how long a pump should run**—using crop, crop stage, field area, soil, irrigation method, local weather and measured pump flow.

It connects three workflows:

1. **Plan water:** Build a crop-aware estimate for each field and update it with rainfall forecasts and field observations.
2. **Manage irrigation:** Create an irrigation session, set a target duration and receive a clear stop reminder. Later, optional hardware can measure actual motor state and water flow.
3. **Connect family:** Let a son, daughter or other authorised family member manage schedules remotely and send a local-language IVR call to a farmer who may only have a basic feature phone.

### Product promise

> Right water, right field, right time — with the family connected.

### The product must never imply

- That a weather forecast is guaranteed rainfall.
- That a planned pump duration proves the motor actually ran.
- That a map-derived soil class is a substitute for a field soil test.
- That the estimated crop-water requirement equals the exact amount delivered to the root zone.
- That the app can remotely stop a conventional motor without installed, tested control hardware.

These distinctions are essential for farmer trust and safe irrigation advice.

---

## 2. Users and jobs to be done

| User | Situation | Main job | Most useful interface |
|---|---|---|---|
| Farmer / field operator | Works in the field; may have a low-cost Android phone or feature phone | Understand today's irrigation instruction and know when to stop the motor | Large buttons, local language, voice/IVR, simple status |
| Remote family manager | Lives in a city and supports the farm | Monitor fields, prepare a schedule, receive alerts and contact the farmer | Field dashboard, map, schedule and family alerts |
| Farm owner | Manages multiple plots or shared land | Maintain field, crop, acreage and irrigation history | Field registry and reports |
| Agronomist / pilot administrator | Validates local crop guidance and supports adoption | Review crop rules, source dates, feedback and risk cases | Controlled web/admin console (not required in farmer MVP) |

### Example family scenario

A son in Bengaluru manages a 2-acre farm in Tamil Nadu. His grandfather operates the pump and uses a basic keypad phone. The son registers the field, crop, soil information and irrigation method, then prepares a 45-minute irrigation plan based on locally validated guidance and the pump's measured discharge. At the planned end, FarmWater 360 calls the grandfather in Tamil and asks him to switch off the motor and press **1** to confirm. If the call is unanswered, the system retries once and alerts the son. The app records this as **farmer-confirmed**, not sensor-verified.

If a motor sensor is installed later, the system can separately show **motor detected ON/OFF** and **estimated/measured water delivered**.

---

## 3. Core product modules

### 3.1 Farm and field registration

- Create a farm and invite family members with role-based permissions.
- Select state → district → taluk/sub-district → block/local body → village using maintained government administrative codes where available.
- Locate the farm on a map; draw or adjust each field polygon.
- Store area in acres and hectares, field name, crop, variety, sowing/transplanting date, irrigation method, water source and optional pump details.
- Allow manual village/landmark entry when GPS or map use is difficult.
- Allow a field to have multiple crop cycles over time.

**Important:** The drawn polygon is the farmer's declared field boundary. It is not a legal cadastral boundary unless a verified cadastral layer and authorised workflow support that claim.

### 3.2 Crop and soil profile

For each field, capture:

- Crop and variety (where known).
- Sowing/transplanting date and crop stage.
- Area and planting geometry where relevant.
- Soil texture/class: sandy, loamy, clayey or locally mapped soil series.
- Soil test / Soil Health Card values when the farmer has them.
- Irrigation method: surface/flood, furrow, sprinkler, drip or other.
- Optional observed conditions: soil moisture feel, standing water, visible stress, leaks and blocked emitters.

The map may prefill a **likely mapped soil class**, but the app must label it as an approximate regional layer. Soil maps are static or periodically updated reference layers, not real-time soil sensors. A field soil test or verified Soil Health Card should take precedence.

### 3.3 Crop-water recommendation engine

The recommendation should answer four farmer-friendly questions:

1. **Irrigate today?** Yes / reduce / wait and review / urgent field check.
2. **How much?** Recommended net and gross irrigation depth, in millimetres, plus estimated volume in litres or cubic metres.
3. **How long?** Pump or drip-zone runtime only when measured flow information is available.
4. **Why?** Crop stage, recent rainfall, forecast, soil and irrigation method in plain language.

#### Recommended calculation framework

For many non-paddy crops, use the FAO crop-coefficient approach as a starting framework:

- `ETc = ETo × Kc`
- `ETo` is reference evapotranspiration from weather data or a validated local estimate.
- `Kc` is the crop coefficient for the relevant crop and growth stage.
- `ETc` is estimated crop evapotranspiration.
- `Net irrigation need = max(0, ETc − effective rainfall − usable soil-water contribution)` over the chosen planning period.
- `Gross application depth = net irrigation need ÷ application efficiency`.
- `Water volume (litres) = gross depth (mm) × field area (m²)`.
- `Pump runtime (minutes) = required volume (litres) ÷ measured pump discharge (litres/minute)`.

Useful unit identity: **1 mm of water over 1 m² = 1 litre**. 1 acre is approximately 4,046.86 m².

This is a modelling framework, not a universal crop prescription. The production engine must store source, crop variety, stage lengths, Kc values, irrigation efficiency assumptions and local adjustments with every rule version. Use local TNAU/ICAR guidance and agronomist review to calibrate it.

#### Special cases

- **Paddy:** Do not apply the ordinary ETc-only shortcut as the complete water model. Include establishment/land preparation, ponding depth targets where applicable, seepage/percolation, field drainage, critical stages, and local water-management practice. TNAU explicitly describes critical stages and warns against prolonged deep inundation during some stages.
- **Drip:** Prefer crop- and stage-specific per-plant or per-area guidance, emitter discharge and number of operating zones. Runtime depends on the measured delivery of the actual drip system.
- **Surface/flood/furrow:** Account for field application efficiency, bund leakage, field slope, distribution uniformity and drainage.
- **Sprinkler:** Account for application rate, wind and system efficiency.
- **Waterlogging-prone plots:** A recommendation may be to inspect drainage or avoid adding water, not simply to reduce a timer.

#### Pump-flow calibration

A motor's horsepower or nameplate rating is not enough to calculate the delivered volume reliably. During onboarding, ask the farmer to:

- Use a suitable calibrated flow meter where practical; or
- Measure discharge at the field outlet using a known-volume container and timed fill, repeated safely; or
- Obtain a technician's measured flow rate.

Store the test date and measurement method. Recheck when pump, pipe, borewell level, valves or irrigation zones change. The app should show a wide uncertainty band when flow is estimated rather than measured.

### 3.4 Weather intelligence

Use weather as an input to the water balance, not as an isolated rain/no-rain banner.

- Short-term rainfall amount and probability.
- Hourly or daily forecast, temperature, humidity, wind and ET₀ where available.
- Current conditions and district warnings.
- Recent observed rainfall, not just forecast rainfall.
- Effective rainfall estimate: account for runoff, interception, evaporation, soil infiltration and water retained in the root zone.
- Weather-data source, issue time, valid time and last update.

Recommendation wording should be cautious: **“Rain is forecast; review or reduce the planned irrigation”**, not “Rain is certain; do not irrigate.” Only postpone automatically when a locally validated threshold and forecast-confidence policy support it. Farmers should be able to report actual rain in their field.

### 3.5 Farm map and soil layers

Map experience:

- District, taluk/sub-district, block and village navigation where official boundary data is available.
- Clearly distinguish static boundaries/soil layers from frequently refreshed weather alerts; a map is not “real-time soil monitoring” unless a live field sensor is connected.
- Satellite/base map plus farmer-drawn field polygons.
- Soil series/texture layer, terrain/slope layer, waterlogging/flood-risk layer where available, and farm assets such as pump, borewell, tank and inlet/outlet.
- Crop and irrigation status by field.
- Zoom in/out, field search, layer toggles and legend.
- Offline cache of a farmer's saved field boundaries and last-known data; offline basemaps require a tile provider/licence that permits offline storage.

Use Government of Tamil Nadu Soil Atlas and relevant NRSC/Bhuvan/NBSS-LUP resources as candidate sources. Bhuvan's Know Your Resources documentation lists soil, slope, land degradation, groundwater and flood-hazard themes, and notes that parcel-wise information depends on cadastral data availability. **Do not display a soil polygon as parcel-accurate when it is only regional-scale data.**

### 3.6 Irrigation timer and motor-event log

MVP supports a manual session:

1. Farmer or family manager selects a field and approved plan.
2. Farmer presses **Motor started** (or family member logs a scheduled start after confirming by phone).
3. A local/cloud timer counts down and shows the planned stop time.
4. The farmer gets an app alert if online; a feature phone receives an IVR call if enabled.
5. Farmer confirms the motor is off using the app or keypad.
6. The session is saved as `planned`, `farmer_started`, `farmer_confirmed_off`, `missed_confirmation` or `sensor_verified`.

Never label a planned start as a detected motor start. The distinction must remain visible in the app and database.

### 3.7 Family connection and IVR

**Feature-phone-compatible IVR flow:**

- Farmer explicitly opts in to receive irrigation reminders and chooses a language and acceptable calling window.
- Family manager schedules a call at the planned end time.
- IVR says the farm/field name and asks the farmer to check and turn off the motor.
- Keypad: `1` = motor switched off; `2` = need 10 more minutes / call again; `3` = repeat the message.
- If unanswered, retry according to a conservative policy (for example, one retry after a few minutes); then notify the family manager.
- Log call attempts and keypad response. Do not assume that a connected call means the motor is off.

**AI voice assistant:** Keep the MVP to reviewed, pre-recorded or reviewed text-to-speech prompts and DTMF. Add open-ended AI conversation only after Tamil/Kannada/Malayalam speech recognition, noisy-line handling, escalation, consent and safety have been tested. Use a human/known contact fallback for ambiguous replies.

Any outbound telecom workflow must be reviewed with the selected provider and compliance adviser for current TRAI/DLT requirements, consent, calling categories, caller-ID rules and opt-out handling. Do not treat a normal product reminder as an exemption from telecom rules.

### 3.8 Notifications

- Irrigation scheduled / starts soon / planned stop time.
- Rain forecast update that changes a recommendation.
- Forecast warning or heavy-rain alert.
- Missed IVR call or missing motor-off confirmation.
- Waterlogging/standing-water observation and drainage reminder.
- Soil-test reminder and crop-stage update.

Every alert needs a timestamp, language, source and clear action. Avoid repeated low-value alerts; allow quiet hours and family escalation settings.

### 3.9 Reports and learning

- Irrigation history per field and crop cycle.
- Planned versus farmer-confirmed runtime.
- Measured water volume only when flow data exists.
- Rainfall and recommendation history.
- Missed reminder / confirmation log.
- Farmer feedback: recommendation helpful, too much water, too little water, field still dry, standing water.

Do not claim “water saved” from runtime alone. Calculate savings only against a defensible baseline and measured volume or calibrated flow.

---

## 4. MVP scope — build this first

### MVP must-have

1. Phone-based sign-in and farmer/family profiles with consent.
2. English, Tamil, Kannada and Malayalam UI strings for core flows.
3. Farm and field creation with acreage, crop, crop date, soil class and irrigation method.
4. Field map with farmer-drawn polygon and clearly labelled regional soil layer where source data is available.
5. First crop-water rule set for a small, agronomist-approved crop/variety/region set.
6. Weather forecast integration and conservative rain-aware recommendation.
7. Water requirement in mm and litres; runtime only when pump flow has been calibrated.
8. Manual motor session timer and irrigation log.
9. Scheduled IVR end-of-session reminder to a basic phone, with DTMF confirmation and family escalation.
10. Offline field profile and queued sync for low-connectivity use.
11. Admin configuration for crop rules, translations, sources and version dates.

### Explicitly out of MVP

- Remote motor ON/OFF control.
- Claims of live motor state without a sensor.
- AI voice conversation that improvises agronomic instructions.
- AI-generated crop prescriptions without approved deterministic constraints.
- Computer-vision disease diagnosis.
- Satellite-based parcel-level soil moisture presented as ground truth.
- All-crop/all-district coverage on day one.
- Marketplace, credit, insurance or yield prediction.

### Recommended initial crop rollout

Start with **three locally common crops in one selected pilot cluster**, chosen with the district agriculture office/FPO/TNAU extension team. Candidate crops for validation include paddy, banana and groundnut because TNAU publishes crop-specific water-management guidance for these crops. This is a candidate set, not a final district/crop decision. Paddy requires its own water-balance module.

---

## 5. Recommended Android and backend technology stack

| Layer | Recommendation | Why |
|---|---|---|
| Android app | Kotlin + Jetpack Compose + Material 3 | Native Android UX, accessible large controls, animations and long-term maintainability |
| App architecture | MVVM + repository pattern; feature modules | Separates screens, local data, business rules and remote APIs |
| Offline storage | Room + DataStore | Saved farm/field plans, queued actions, language and user preferences |
| Background sync | WorkManager + Kotlin Coroutines | Durable retries and network-aware sync |
| Push notifications | Firebase Cloud Messaging | Push delivery when the device has data connectivity and permissions |
| Maps | MapLibre Native Android | Flexible map rendering and vector/raster layers; pair with a licensed tile/data provider or self-hosted tiles |
| API backend | Python FastAPI | Typed APIs and strong fit for weather/agronomy calculation services |
| Main database | PostgreSQL + PostGIS | Relational farm data plus spatial field polygons, soil and risk layers |
| Cache / jobs | Redis + Celery (or a managed queue) | Weather refresh, IVR scheduling, retries and alert processing |
| Object storage | S3-compatible storage | Soil cards, field photos, reports and audio assets |
| Authentication | Phone OTP through a verified provider; short-lived access tokens | Suitable for family accounts and farmer onboarding; cost and abuse controls required |
| IVR | Exotel or Knowlarity, subject to provider evaluation | Documented outbound call / IVR workflows and call event reporting |
| Weather | IMD official data as primary; approved commercial fallback if required | Forecasts, rainfall, district warnings and nowcast are essential; source provenance remains visible |
| Admin portal | React / Next.js (optional) | Crop rule review, translation and pilot operations |
| Observability | OpenTelemetry + managed logs/metrics; crash reporting | Trace recommendations, calls, sync failures and user-visible errors |

### Why native Android instead of Flutter for this product

The first target is Android in rural India, with offline-first records, scheduled background work, notifications, phone integration, accessibility and map layers. Kotlin + Jetpack Compose is the strongest default for a native Android-first product. Flutter remains viable if a shared iOS codebase becomes a near-term requirement, but it is not necessary for the Tamil Nadu MVP.

### Map provider decision

Use MapLibre as the rendering SDK, but **do not use the public OpenStreetMap standard tile server as an unrestricted production tile backend**. Choose a hosted provider with the required commercial and offline rights, or operate your own tile infrastructure. Display attribution and follow the exact provider licence. Google Maps is a valid alternative where aerial imagery/place data is important, but its India pricing is usage-based and billing must be configured.

### Weather provider decision

Integrate IMD first through its public API platform after registering and confirming current API access conditions, quotas and service terms. Its documented API catalogue includes location-aware forecasts, district rainfall, nowcast and warnings. TNAU/IMD agro-meteorological advisories should be added as reviewed context. Open-Meteo can be useful for prototyping and secondary model comparison, but its free API is restricted to non-commercial use; a commercial deployment requires a paid licence or another contractually permitted source.

---

## 6. System architecture

```text
Android App (Kotlin / Compose)
  ├── Farmer UI: Home, Fields, Water Plan, Timer, Alerts
  ├── Family UI: Field overview, schedules, IVR status
  ├── Room local database + offline queue
  └── MapLibre map + cached field geometry
          │ HTTPS / sync
          ▼
FastAPI Backend
  ├── Identity & family permissions
  ├── Farm / field / crop-cycle service
  ├── Irrigation Recommendation Service
  │     ├── Crop-rule registry (versioned, source-tagged)
  │     ├── Weather and rainfall normalisation
  │     ├── Effective-rainfall / soil-water model
  │     ├── Irrigation-method and pump-flow calculations
  │     └── Confidence / explanation generation
  ├── Weather ingestion service
  ├── GIS / soil-layer service (PostGIS)
  ├── Irrigation session and event service
  ├── Notification / IVR orchestration service
  └── Audit, consent and feedback service
          │
          ├── PostgreSQL + PostGIS
          ├── Redis + job queue
          ├── IMD / TNAU / approved weather and GIS sources
          ├── FCM push service
          └── IVR provider (Exotel / Knowlarity)
```

### Recommendation engine should be deterministic first

Use transparent, versioned agronomic rules for crop-water calculations. AI may explain the approved recommendation in simple language or help navigate the app, but it must not invent an irrigation quantity. The response record should store input values, output, rule version, source references, weather issue time and confidence flags so that a recommendation can be audited later.

---

## 7. Data model (starter)

| Entity | Important fields |
|---|---|
| User | id, phone, preferred_language, consent_status, role |
| FamilyLink | farm_id, user_id, permission, invite_status |
| Farm | id, owner_id, name, district_lgd_code, subdistrict_lgd_code, village_lgd_code |
| Field | id, farm_id, name, polygon, area_acres, area_m2, mapped_soil_id, soil_confidence |
| CropCycle | id, field_id, crop_code, variety, sowing_date, stage, irrigation_method, status |
| SoilObservation | field_id, observation_date, soil_test_source, soil_texture, pH, EC, organic_carbon, NPK, notes |
| PumpProfile | field_id, pump_type, measured_flow_lpm, measurement_method, tested_at |
| IrrigationPlan | field_id, crop_cycle_id, date, net_mm, gross_mm, volume_litres, runtime_minutes, rule_version, weather_snapshot_id |
| IrrigationSession | plan_id, scheduled_start, actual_start_reported, planned_end, farmer_confirmed_off_at, sensor_on_at, sensor_off_at, state |
| WeatherSnapshot | geometry, source, issued_at, valid_at, rain_mm, rain_probability, eto_mm, warnings, raw_reference |
| IVRCall | session_id, destination, language, provider_call_id, attempt, status, dtmf_response, called_at |
| Alert | user_id, field_id, type, source, created_at, read_at, delivery_status |
| CropRule | crop, variety, region, stage, coefficient/schedule, irrigation method, source_url, reviewed_by, effective_date, version |

Use separate event records for farmer-reported and sensor-detected state. Preserve provenance and timestamps rather than overwriting events.

---

## 8. IVR journey — exact feature-phone flow

**Before using the feature:** the farmer or authorised family manager records the farmer's phone number, preferred call language, consent and allowed call window. The farmer can stop reminders at any time.

**At planned start and schedule end:**

1. At the scheduled start, ask: “Has the motor been switched on? Press 1 for yes, 2 for not yet.” Start the runtime countdown only after a positive confirmation. If unanswered, notify the family manager and do not imply that irrigation has begun.
2. At the calculated end time, say: “Vanakkam. This is your FarmWater irrigation reminder for the North Field.”
2. “The planned watering time is complete. Please check the motor and switch it off if watering is complete.”
3. “Press 1 after switching off. Press 2 if you need another 10 minutes. Press 3 to hear this message again.”
4. `1`: save farmer confirmation and notify the family manager.
5. `2`: ask for a safe maximum extension, log it and schedule one follow-up.
6. No response: retry once, then send a missed-confirmation alert to the family manager.

A call response is **farmer-reported confirmation**, not proof of physical motor state. To verify actual state, install a properly rated current sensor or pump-controller feedback device through a qualified electrician. Do not expose mains control in the app without electrical safety design, manual override, fail-safe behaviour and field testing.

---

## 9. Language and usability design

### Language launch

- English
- Tamil (தமிழ்)
- Kannada (ಕನ್ನಡ)
- Malayalam (മലയാളം)

“Kerala” is the state; the language requested for Kerala users is Malayalam.

### Design principles

- One primary action per screen.
- Large tap targets and readable typography.
- Voice playback for the recommendation and IVR reminders.
- Use familiar units: acres, litres, minutes and local crop names; allow metric units too.
- Avoid relying only on red/green status. Pair colour with text and icons.
- Make the app useful in low light and outdoors; strong contrast and sunlight readability.
- Short sentences; no unexplained terms such as ET₀ or Kc on the farmer-facing screen.
- Show “Why this recommendation?” and “Last updated” for trust.
- Reduce animation intensity and support system font scaling.
- Offline state must be obvious; show when weather and recommendations were last refreshed.

### Visual direction

A calm agricultural palette: deep leaf green, muted sage, warm ivory and restrained water-blue accents. Use rounded cards, simple crop/field illustrations, subtle map transitions and short progress animations. Do not make the farmer interface look like a complex GIS workstation.

---

## 10. Security, privacy and reliability

- Explicit opt-in for family sharing, location, push notifications and IVR calls.
- Farmer can revoke family access and phone-call consent.
- Role-based permissions: owner, family manager, field operator and support/admin.
- Do not expose field coordinates or phone numbers to unauthorised family members.
- Encrypt transport and sensitive stored values; keep provider keys only on the server.
- Audit family schedule changes, crop-rule changes and IVR events.
- Provide data export and account deletion workflow, subject to required retention obligations.
- Rate-limit OTP and IVR operations; protect against call spam and fraudulent invites.
- Retry weather/API jobs safely and display stale-data warnings.
- Prevent duplicate IVR calls with idempotency keys and per-user call limits.
- Preserve a manual operating path when the app, network, weather provider or IVR provider is down.

---

## 11. Pilot plan and feasibility

### Phase 0 — Co-design and agronomy validation

- Choose one pilot district/block and an FPO or farmer group.
- Interview farmers, family managers, pump technicians and local agricultural extension staff.
- Select three crops based on prevalence and availability of reviewed local guidance.
- Validate crop varieties, sowing windows, soil classes, irrigation methods and stage rules with TNAU/extension experts.
- Test phone ownership, network availability, local language and willingness to receive IVR calls.
- Identify lawful, licensed weather, soil, map and telephony data sources.

### Phase 1 — MVP build

- Android farmer/family app, farm/field registry and map drawing.
- Versioned crop-water calculator for the selected crops.
- Weather ingest, rainfall-aware plan and explanation.
- Timer, manual motor log and IVR keypad flow.
- Core language strings and low-connectivity sync.
- Admin capability to correct crop rules and translations.

### Phase 2 — Controlled field pilot

- Run the app alongside existing farmer practice; do not remove normal extension advice.
- Compare recommendations with agronomist-reviewed field observations.
- Record rain, actual irrigation, pump flow where measurable, farmer confirmation and crop condition.
- Review missed calls, incorrect reminders and over/under-irrigation complaints weekly.
- Adjust thresholds and crop rules before widening coverage.

### Phase 3 — Connected field hardware

- Optional pump current sensor or controller feedback for actual motor ON/OFF.
- Optional water-flow meter for delivered volume.
- Optional soil-moisture probe and field rain gauge.
- Expand to more crops, districts and additional language voice assets only after validation.

### Feasibility matrix

| Feature | MVP feasibility | Dependency / condition |
|---|---|---|
| Crop + acreage water estimate | High, with limited validated crop rules | TNAU/ICAR sources, variety/stage data and agronomist review |
| District/block map and field drawing | High | Licensed basemap and maintained admin boundaries |
| Regional soil overlay | Medium | Map access, scale, licence and local data coverage; field validation required |
| Rain-aware recommendations | High–medium | IMD access, forecast freshness and effective-rainfall model |
| App push reminders | High | Internet, device notification permission and supported Play services |
| Feature-phone IVR reminder | High, subject to provider onboarding | Consent, number verification, telecom compliance and per-call cost |
| Actual motor ON/OFF detection | Low without hardware; medium with sensor | Electrical installation, safe telemetry, connectivity and maintenance |
| Actual water delivered | Low without flow meter; medium with flow meter | Calibrated sensor and field validation |
| Fully conversational AI voice agent | Medium–low for MVP | Language ASR/TTS quality, noisy calls, safety guardrails and cost |
| Automatic remote motor shutoff | Not in MVP | Certified controller, electrical safety review, failsafes and farmer consent |

---

## 12. Success metrics

Measure outcomes, not just downloads:

1. **Water measurement:** Litres applied per field/acre, compared with a documented baseline wherever a flow meter or measured discharge is available.
2. **Irrigation efficiency:** Share of recommendations followed, adjusted or rejected, with reasons.
3. **Over-irrigation indicators:** Farmer-reported standing water, excess runtime and avoidable irrigation after useful rainfall.
4. **Crop safety:** No increase in crop-stress incidents attributable to app recommendations; review adverse events quickly.
5. **Reminder reliability:** IVR delivery, answer rate, keypad confirmation rate, retries and family escalation rate.
6. **Usability:** Time to create a field, language completion, task success among older farmers and support calls per user.
7. **Data quality:** Weather freshness, soil-source coverage, pump-flow calibration age and percentage of recommendations with complete provenance.

Do not publish a “water saved” percentage until the pilot has reliable measured baselines and comparison data.

---

## 13. MVP acceptance criteria

A release candidate is acceptable when:

- A farmer can register a field and crop without needing a map if they prefer manual entry.
- The app shows the source and freshness of weather inputs.
- Every water recommendation displays its crop, stage, method, area, rule version and confidence/limitations.
- The user can see net depth, gross depth and estimated volume separately.
- Runtime is hidden or labelled unavailable until pump flow is calibrated.
- Paddy uses a separately reviewed water-management rule set.
- The user can schedule, cancel and reschedule an IVR call.
- The farmer can confirm “motor off” by keypad on a basic phone.
- Missed confirmation escalates to the authorised family manager.
- The UI distinguishes farmer-reported events from sensor-confirmed events.
- Core tasks work offline and sync safely when connectivity returns.
- English, Tamil, Kannada and Malayalam core journeys are reviewed by native speakers.
- A clear disclaimer says the recommendation is an estimate and local agronomic advice takes precedence.

---

## 14. Research references

The following sources informed the design. Before production, verify current API access, licensing, district coverage and revision dates directly with each provider.

1. Tamil Nadu Agricultural University (TNAU), **Water Requirements of Agricultural Crops** — crop duration and total water-requirement reference values for selected crops: https://www.agritech.tnau.ac.in/agriculture/agri_irrigationmgt_waterrequirements.html
2. TNAU, **Rice water management** — critical stages, ponding and drainage practices: https://www.agritech.tnau.ac.in/agriculture/agri_cropproduction_cereals_rice_tranpudlow_mainfield_water_mgmt.html
3. TNAU, **Banana irrigation management** — irrigation intervals and crop-specific water-management examples: https://www.agritech.tnau.ac.in/expert_system/banana/irrigationmanagement.html
4. TNAU, **Banana expert system FAQ** — examples of drip volume by plant and growth stage: https://www.agritech.tnau.ac.in/expert_system/banana/faq's.html
5. FAO, **Irrigation and Drainage Paper 56: Crop Evapotranspiration** — reference ET and crop coefficient method: https://www.fao.org/4/X0490E/X0490E00.htm
6. FAO, **Irrigation Water Needs** — effective rainfall and irrigation need: https://www.fao.org/4/s2022e/s2022e08.htm
7. India Meteorological Department, **Public API Reference** — forecast, current weather, district rainfall, nowcast and warning APIs: https://api.imd.gov.in/public/api_reference.html
8. IMD, **Agromet Advisory Services** — district bulletins, local-language advisories and forecasts: https://mausam.imd.gov.in/responsive/agromet_adv_ser_state_current.php
9. TNAU, **District Agro-Meteorological Advisory**: https://www.agritech.tnau.ac.in/agrometeorologicaladvisory/agro_meteorological_advisory_tnau_district.html
10. Government of Tamil Nadu, **Soil Atlas**: https://www.tnagrisnet.tn.gov.in/home/atlas/en
11. NRSC / ISRO, **Bhuvan Know Your Resources** — soil, slope, groundwater, land degradation, flood hazard and parcel-coverage caveats: https://bhuvanlite.nrsc.gov.in/kyrdemo/
12. Ministry of Panchayati Raj, **Local Government Directory** — administrative hierarchy and LGD codes: https://panchayat.gov.in/lgd/
13. Open Government Data Platform, **Local Government Directory dataset** — updated administrative datasets: https://data.gov.in/catalog/local-government-directory-lgd
14. Android Developers, **Jetpack Compose** — recommended modern native Android UI toolkit: https://developer.android.com/compose
15. Android Developers, **Offline-first architecture** — local data, queued writes and WorkManager pattern: https://developer.android.com/topic/architecture/data-layer/offline-first
16. MapLibre, **Android documentation**: https://maplibre.org/maplibre-native/docs/book/platforms/android/android-documentation.html
17. OpenStreetMap Foundation, **Tile Usage Policy** — production tile-server restrictions, attribution and no bulk prefetching on the standard tile server: https://operations.osmfoundation.org/policies/tiles/
18. Open-Meteo, **API documentation**: https://open-meteo.com/en/docs and **commercial-use terms**: https://open-meteo.com/en/terms
19. Exotel, **Programmable Voice API guide**: https://docs.exotel.com/voice-apis/developer-guide-navigating-exotels-programmable-voice-apis
20. Knowlarity, **Call API reference**: https://developer.knowlarity.com/user/
21. TRAI, **Advice to Telemarketers** — definitions and requirements around commercial communications and consent: https://www.trai.gov.in/advice-telemarketers

---

## 15. Final product recommendation

Build FarmWater 360 as an **offline-first, Android-native irrigation decision and family reminder product**, not as an IoT automation product on day one.

The most valuable initial release is a trusted recommendation engine + simple field map + manual irrigation timer + feature-phone IVR confirmation. That combination addresses the farmer's actual water-planning problem and the family's distance problem without requiring every farmer to purchase sensors or replace a working motor.

Once the pilot proves that crop-specific recommendations are locally safe and useful, add water-flow meters and motor-state sensors to transform estimated irrigation into measured irrigation. This is the path from a credible MVP to a genuinely smart water-management platform.
