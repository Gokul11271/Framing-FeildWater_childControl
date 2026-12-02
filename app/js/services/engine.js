/*
 * FarmWater water-requirement engine (on-device copy).
 * Line-for-line twin of backend/app/services/water_engine.py; the parity test
 * (backend/tests/test_engine_parity.py) runs both. Change them together.
 */
(function () {
  const A = () => FW.AGRONOMY;
  const byId = (list, id, kind) => {
    const item = list.find((x) => x.id === id);
    if (!item) throw new Error("Unknown " + kind + ": " + id);
    return item;
  };
  const r1 = (x) => Math.floor(x * 10 + 0.5) / 10;
  const r0 = (x) => Math.floor(x + 0.5);

  const crop = (id) => byId(A().crops, id, "crop");
  // Stage ids were standardised; map an old saved id (e.g. "tillering") to its new id.
  const stage = (cropId, stageId) => byId(crop(cropId).stages, (A().legacy_stage_ids || {})[stageId] || stageId, "growth stage");
  const soil = (id) => byId(A().soils, id, "soil type");
  const method = (id) => byId(A().methods, id, "irrigation method");

  function daysSince(isoDate, today) {
    const d0 = new Date(isoDate + "T00:00:00");
    const t = today ? new Date(today) : new Date();
    t.setHours(0, 0, 0, 0);
    return Math.round((t - d0) / 86400000);
  }

  function stageForPlantingDate(cropId, isoDate, today) {
    const c = crop(cropId);
    let days = daysSince(isoDate, today);
    if (c.perennial) days %= c.duration_days;   // trees: the season repeats every year
    const stages = c.stages;
    for (const st of stages) if (days <= st.to_day) return st;
    return stages[stages.length - 1];
  }

  function calculate(o) {
    if (!(o.area_acres > 0)) throw new Error("Field area must be greater than zero");
    const k = A().constants;
    const c = crop(o.crop_id), st = stage(o.crop_id, o.stage_id), s = soil(o.soil_id), m = method(o.method_id);

    const et0 = o.et0_mm && o.et0_mm > 0 ? o.et0_mm : k.default_et0_mm_day;
    const pump = o.pump_lpm && o.pump_lpm > 0 ? o.pump_lpm : k.default_pump_lpm;
    const kc = st.kc;
    const etc = et0 * kc;
    const eff = m.efficiency;
    const advisories = [];

    // 1. Base requirement
    let net, interval;
    if (c.model === "paddy") {
      const ponding = st.ponding_mm || 0;
      if (ponding <= 0) { net = 0; interval = 0; }
      else {
        const dailyLoss = etc + s.percolation_mm_day;
        interval = Math.max(1, Math.min(k.max_interval_days, Math.floor(ponding / dailyLoss)));
        net = ponding;
      }
    } else {
      const taw = s.awc_mm_per_m * st.root_m;
      const raw = taw * c.p;
      if (etc <= 0) { net = 0; interval = 0; }
      else if (o.method_id === "drip") { interval = 1; net = etc; }
      else {
        interval = Math.max(1, Math.min(k.max_interval_days, Math.floor(raw / etc)));
        net = Math.min(raw, etc * interval);
      }
    }

    // 2. Weather adjustment
    const forecast = o.forecast || [];
    const look = forecast.slice(0, k.rain_lookahead_days);
    const wet = look.filter((d) => (d.rain_prob || 0) >= k.rain_probability_threshold_pct);
    const effRain = wet.reduce((sum, d) => sum + (d.rain_mm || 0) * k.effective_rain_factor, 0);
    const heavy = wet.some((d) => (d.rain_mm || 0) >= k.heavy_rain_mm);

    let decision, reason, appliedNet;
    if (net <= 0) {
      decision = "SKIP"; appliedNet = 0;
      reason = c.model === "paddy" ? "drain_before_harvest" : "no_water_needed";
    } else if (heavy) {
      decision = "SKIP"; reason = "heavy_rain"; appliedNet = 0;
    } else if (effRain >= 0.8 * net || (effRain >= 0.5 * net && !st.critical)) {
      decision = "POSTPONE"; reason = "rain_expected"; appliedNet = 0;
    } else if (effRain >= 0.25 * net) {
      decision = "REDUCE"; reason = "partial_rain"; appliedNet = net - effRain;
    } else {
      decision = "IRRIGATE"; appliedNet = net;
      reason = effRain > 0 ? "light_rain" : forecast.length ? "no_rain" : "no_forecast";
    }

    // 3. Volumes and duration
    const litresPerMm = o.area_acres * k.litres_per_mm_per_acre;
    const gross = net / eff;
    const appliedGross = appliedNet / eff;
    const baseLitres = gross * litresPerMm;
    const litres = appliedGross * litresPerMm;
    const duration = litres > 0 ? Math.ceil(litres / pump) : 0;
    const baseDuration = baseLitres > 0 ? Math.ceil(baseLitres / pump) : 0;

    // 4. Risk + advisories
    const score = s.waterlog_base + (heavy ? 2 : effRain > 0 ? 1 : 0);
    const risk = score <= 1 ? "low" : score === 2 ? "medium" : "high";
    if (st.critical) advisories.push("critical_stage");
    if (duration > k.long_session_minutes) advisories.push("split_sessions");
    if (o.tmax_c != null && o.tmax_c >= 35) advisories.push("irrigate_early_morning");
    if (o.method_id === "normal" && (o.soil_id === "sandy" || o.soil_id === "red_sandy_loam") && c.model !== "paddy")
      advisories.push("consider_drip");
    if (risk === "high") advisories.push("waterlogging_risk");

    return {
      decision, reason, advisories,
      crop_id: o.crop_id, stage_id: o.stage_id, soil_id: o.soil_id, method_id: o.method_id,
      area_acres: o.area_acres,
      et0_mm: r1(et0), kc, etc_mm_day: r1(etc), efficiency: eff,
      net_mm: r1(net), gross_mm: r1(gross), effective_rain_mm: r1(effRain), applied_gross_mm: r1(appliedGross),
      base_water_litres: r0(baseLitres), water_litres: r0(litres), pump_lpm: pump,
      base_duration_minutes: baseDuration, duration_minutes: duration,
      interval_days: interval, waterlogging_risk: risk, estimate: true,
    };
  }

  FW.engine = { calculate, crop, stage, soil, method, stageForPlantingDate, daysSince };
})();
