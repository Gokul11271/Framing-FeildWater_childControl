/* Step 6 - Weather & advisory: live forecast for the field and the weather-adjusted decision. */
(function () {
  const esc = FW.esc;

  function decisionCard(r) {
    const m = FW.ui.decisionMeta(r.decision);
    const changed = r.water_litres !== r.base_water_litres;
    return '<div class="decision ' + m.cls + '">' +
      '<div class="decision-ic">' + FW.icon(m.icon) + "</div>" +
      '<div class="decision-body"><span class="decision-kicker">' + esc(FW.t("recommendation")) + "</span>" +
      "<h2>" + esc(FW.t(m.key)) + "</h2><p>" + esc(FW.t("reason_" + r.reason, { rain: r.effective_rain_mm })) + "</p>" +
      (r.water_litres > 0
        ? '<div class="decision-stats"><span>' + FW.icon("droplet") + "<b>" + FW.fmt.litres(r.water_litres) + " L</b>" + (changed ? " <s>" + FW.fmt.litres(r.base_water_litres) + "</s>" : "") + "</span>" +
          "<span>" + FW.icon("clock") + "<b>" + esc(FW.fmt.duration(r.duration_minutes)) + "</b></span></div>"
        : "") +
      "</div></div>";
  }

  function forecastStrip(days) {
    return '<div class="forecast" role="list">' + days.map((d, i) =>
      '<div class="fc-day ' + (i === 0 ? "today" : "") + '" role="listitem">' +
      '<span class="fc-name">' + esc(i === 0 ? FW.t("today") : i === 1 ? FW.t("tomorrow") : FW.fmt.weekday(d.date + "T00:00")) + "</span>" +
      FW.icon(FW.weatherIcon(d.code), "fc-ic") +
      '<span class="fc-temp"><b>' + Math.round(d.tmax_c) + "°</b> " + Math.round(d.tmin_c) + "°</span>" +
      '<span class="fc-rain"><i style="height:' + Math.max(4, d.rain_prob) + '%"></i></span>' +
      '<span class="fc-prob">' + d.rain_prob + "%</span>" +
      '<span class="fc-mm">' + (d.rain_mm ? d.rain_mm.toFixed(1) + " mm" : "-") + "</span></div>").join("") + "</div>";
  }

  function hourlyStrip(hours) {
    if (!hours.length) return "";
    return '<div class="card"><div class="card-head"><h3>' + FW.icon("clock") + esc(FW.t("next_12_hours")) + "</h3></div>" +
      '<div class="hourly" role="list">' + hours.map((h, i) =>
        '<div class="hr ' + (h.rain_prob >= 50 ? "wet" : "") + '" role="listitem"><span class="hr-time">' + esc(i === 0 ? FW.t("now") : FW.fmt.time(h.time)) + "</span>" +
        FW.icon(FW.weatherIcon(h.code), "hr-ic") + "<b>" + Math.round(h.temp_c) + "°</b>" +
        '<span class="hr-prob">' + FW.icon("droplet") + h.rain_prob + "%</span>" +
        (h.rain_mm ? '<span class="hr-mm">' + h.rain_mm.toFixed(1) + " mm</span>" : "") + "</div>").join("") + "</div></div>";
  }

  function liveBadge(w) {
    const obs = w.data.observed_at;
    if (w.stale) return '<span class="live-badge off">' + FW.icon("wifi-off") + esc(FW.t("weather_stale", { t: FW.fmt.ago(w.fetched_at) })) + "</span>";
    return '<span class="live-badge"><i></i>' + esc(FW.t("live")) + (obs ? " · " + esc(FW.t("as_of", { t: FW.fmt.time(obs) })) : "") + "</span>";
  }

  function body(field, out) {
    const w = out.weather;
    const s = FW.store.get();
    const place = [s.profile.village, s.profile.district].filter(Boolean).join(", ");
    let html = '<div class="loc-row">' + FW.icon("pin") + "<b>" + esc(field.name) + "</b><span>" + esc(place) + "</span></div>";
    if (!w) {
      html += '<div class="card notice warn">' + FW.icon("wifi-off") + "<div><b>" + esc(FW.t("weather_unavailable")) + "</b><p>" + esc(FW.t("weather_unavailable_text")) + "</p></div></div>";
      return html + decisionCard(out.rec);
    }
    const days = FW.weather.upcoming(w.data);
    const cur = w.data.current || {};
    const today = days[0] || {};
    html += '<div class="split-2"><div class="col">' +
      '<div class="wx-now">' +
      liveBadge(w) +
      '<div class="wx-main">' + FW.icon(FW.weatherIcon(cur.code), "wx-ic") +
      '<div><div class="wx-temp">' + Math.round(cur.temperature_c != null ? cur.temperature_c : today.tmax_c) + "°C</div>" +
      '<div class="wx-cond">' + esc(FW.t(FW.weatherLabelKey(cur.code))) +
      (cur.feels_like_c != null ? " · " + esc(FW.t("feels_like", { t: Math.round(cur.feels_like_c) })) : "") + "</div></div></div>" +
      '<div class="wx-meta">' +
      "<span>" + FW.icon("droplets") + esc(FW.t("humidity")) + " <b>" + (cur.humidity_pct != null ? Math.round(cur.humidity_pct) + "%" : "-") + "</b></span>" +
      "<span>" + FW.icon("wind") + esc(FW.t("wind")) + " <b>" + (cur.wind_kmh != null ? Math.round(cur.wind_kmh) + " km/h" : "-") + "</b></span>" +
      "<span>" + FW.icon("cloud-rain") + esc(FW.t("rain_now")) + " <b>" + (cur.rain_now_mm != null ? cur.rain_now_mm.toFixed(1) + " mm" : "-") + "</b></span>" +
      "<span>" + FW.icon("cloud") + esc(FW.t("cloud_cover")) + " <b>" + (cur.cloud_pct != null ? Math.round(cur.cloud_pct) + "%" : "-") + "</b></span>" +
      "<span>" + FW.icon("droplet") + esc(FW.t("rain_chance")) + " <b>" + (today.rain_prob != null ? today.rain_prob + "%" : "-") + "</b></span>" +
      "<span>" + FW.icon("sun") + "ET₀ <b>" + (today.et0_mm != null ? today.et0_mm.toFixed(1) + " mm" : "-") + "</b></span>" +
      "</div>" +
      '<p class="wx-updated">' + esc(FW.t("updated_ago", { t: FW.fmt.ago(w.fetched_at) })) + " · " + esc(FW.t("auto_refresh")) + "</p>" +
      "</div>" +
      decisionCard(out.rec) +
      "</div>" +
      '<div class="col">' + hourlyStrip(FW.weather.nextHours(w.data, 12)) +
      '<div class="card"><div class="card-head"><h3>' + FW.icon("calendar") + esc(FW.t("forecast_7day")) + "</h3></div>" + forecastStrip(days) + "</div>" +
      '<p class="muted small">' + FW.icon("info") + esc(FW.t("weather_rule_note")) + "</p></div></div>";
    return html;
  }

  FW.screens.weather = {
    id: "weather",
    titleKey: "weather_title",
    subKey: "weather_sub",
    render(ctx) {
      const s = FW.store.get();
      const field = FW.store.field(ctx.params.id || s.activeFieldId);
      if (!field || !field.crop) return { body: '<div class="empty">' + FW.icon("sprout") + "<p>" + esc(FW.t("need_crop")) + "</p></div>" };
      return {
        wide: true,
        actions: '<button class="icon-btn" id="wxRefresh" aria-label="' + esc(FW.t("refresh")) + '">' + FW.icon("refresh") + "</button>",
        body: FW.ui.fieldPicker(s, field, "weather") + '<div id="wxBody" data-field="' + esc(field.id) + '"><div class="skeleton tall"></div><div class="skeleton"></div></div>',
        footer: '<button class="btn btn-primary btn-lg block" id="wxNext">' + FW.icon("timer") + esc(FW.t("plan_irrigation")) + FW.icon("arrow-right") + "</button>",
      };
    },
    mount(root) {
      FW.ui.bindFieldPicker(root);
      const box = root.querySelector("#wxBody");
      if (!box) return;
      const field = FW.store.field(box.dataset.field);
      let lastDecision = null;
      const load = async (force) => {
        const out = await FW.irrigation.recommend(field, { force });
        if (!root.isConnected) return;
        box.innerHTML = body(field, out);
        if ((out.rec.decision === "POSTPONE" || out.rec.decision === "SKIP") && out.rec.decision !== lastDecision) FW.mascot.alert();
        lastDecision = out.rec.decision;
      };
      load(false);
      // Real-time: refresh every 5 minutes while open, and when the farmer comes back to the app
      const timer = setInterval(() => document.visibilityState === "visible" && load(true), 5 * 60 * 1000);
      const onVisible = () => { if (document.visibilityState === "visible") load(false); };
      document.addEventListener("visibilitychange", onVisible);
      window.addEventListener("online", onVisible);
      FW.screens.weather._cleanup = () => { clearInterval(timer); document.removeEventListener("visibilitychange", onVisible); window.removeEventListener("online", onVisible); };
      const btn = root.querySelector("#wxRefresh");
      btn.addEventListener("click", async () => {
        btn.classList.add("spin");
        await load(true);
        btn.classList.remove("spin");
      });
      root.querySelector("#wxNext").addEventListener("click", () => FW.router.go("irrigation", { id: field.id }));
    },
    unmount() { if (this._cleanup) this._cleanup(); this._cleanup = null; },
  };
})();
