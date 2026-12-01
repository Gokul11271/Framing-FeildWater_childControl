/*
 * Weather for a location. Order: cloud backend -> Open-Meteo directly -> last cached copy.
 * Shape matches backend/app/services/weather_service.py.
 */
(function () {
  const FRESH_MS = 10 * 60 * 1000;   // Open-Meteo updates current conditions every 15 min
  const key = (lat, lng) => lat.toFixed(2) + "," + lng.toFixed(2);

  function normalise(raw) {
    const cur = raw.current || {}, d = raw.daily || {}, h = raw.hourly || {};
    return {
      source: "open-meteo",
      observed_at: cur.time,
      timezone: raw.timezone,
      current: { temperature_c: cur.temperature_2m, feels_like_c: cur.apparent_temperature, humidity_pct: cur.relative_humidity_2m,
        rain_now_mm: cur.precipitation, cloud_pct: cur.cloud_cover, wind_kmh: cur.wind_speed_10m, code: cur.weather_code, is_day: cur.is_day },
      hourly: (h.time || []).map((t, i) => ({ time: t, temp_c: h.temperature_2m[i], rain_prob: h.precipitation_probability[i] || 0,
        rain_mm: h.precipitation[i] || 0, code: h.weather_code[i] })),
      daily: (d.time || []).map((day, i) => ({
        date: day, tmax_c: d.temperature_2m_max[i], tmin_c: d.temperature_2m_min[i],
        rain_mm: d.precipitation_sum[i] || 0, rain_prob: d.precipitation_probability_max[i] || 0,
        et0_mm: d.et0_fao_evapotranspiration[i], code: d.weather_code[i],
      })),
    };
  }

  async function direct(lat, lng) {
    const url = "https://api.open-meteo.com/v1/forecast?latitude=" + lat + "&longitude=" + lng +
      "&current=temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,cloud_cover,wind_speed_10m,weather_code,is_day" +
      "&hourly=temperature_2m,precipitation_probability,precipitation,weather_code&forecast_hours=12" +
      "&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,et0_fao_evapotranspiration,weather_code" +
      "&timezone=auto&forecast_days=7";
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 9000);
    try {
      const r = await fetch(url, { signal: ctrl.signal });
      if (!r.ok) throw new Error("HTTP " + r.status);
      return normalise(await r.json());
    } finally { clearTimeout(t); }
  }

  /** Returns { data, fetched_at, stale } or null when nothing is available. */
  async function get(lat, lng, opts) {
    if (lat == null || lng == null) return null;
    const k = key(lat, lng);
    const cached = FW.store.get().weatherCache[k];
    if (cached && !(opts && opts.force) && Date.now() - new Date(cached.fetched_at) < FRESH_MS) return Object.assign({ stale: false }, cached);

    let data = null;
    if (navigator.onLine) {
      if (FW.api.base()) {
        try { data = await FW.api.get("/weather/point?lat=" + lat + "&lng=" + lng); } catch (e) { data = null; }
      }
      if (!data) { try { data = await direct(lat, lng); } catch (e) { data = null; } }
    }
    if (data && data.daily && data.daily.length) {
      const entry = { data, fetched_at: new Date().toISOString() };
      FW.store.update((s) => {
        s.weatherCache[k] = entry;
        const keys = Object.keys(s.weatherCache);
        if (keys.length > 8) delete s.weatherCache[keys[0]];
      }, { local: true });
      return Object.assign({ stale: false }, entry);
    }
    return cached ? Object.assign({ stale: true }, cached) : null;
  }

  /** Today onward only (a cached forecast may start yesterday). */
  function upcoming(data) {
    const today = new Date().toISOString().slice(0, 10);
    return (data.daily || []).filter((d) => d.date >= today);
  }

  function engineInputs(w) {
    if (!w || !w.data) return { et0_mm: null, forecast: [], tmax_c: null };
    const days = upcoming(w.data);
    if (!days.length) return { et0_mm: null, forecast: [], tmax_c: null };
    return { et0_mm: days[0].et0_mm, forecast: days.map((d) => ({ rain_mm: d.rain_mm, rain_prob: d.rain_prob })), tmax_c: days[0].tmax_c };
  }

  /** Next hours from the current hour on (cached data may contain hours that have passed). */
  function nextHours(data, n) {
    const now = new Date(); now.setMinutes(0, 0, 0);
    return (data.hourly || []).filter((x) => new Date(x.time) >= now).slice(0, n || 12);
  }

  const isFresh = (w) => !!(w && !w.stale && Date.now() - new Date(w.fetched_at) < FRESH_MS);

  FW.weather = { get, engineInputs, upcoming, nextHours, isFresh, FRESH_MS };
})();
