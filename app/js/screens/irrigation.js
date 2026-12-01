/*
 * Step 7 - Irrigation schedule & manual motor timer.
 * Farmer switches the motor ON -> Start -> countdown -> reminder (+ IVR call) -> Motor OFF.
 */
(function () {
  const esc = FW.esc;
  const RING = 2 * Math.PI * 54;
  let state = { field: null, out: null, minutes: 0, override: false, offTick: null, offEvents: [] };

  function planCard(field, r) {
    const m = FW.ui.decisionMeta(r.decision);
    const crop = FW.engine.crop(field.crop.crop_id);
    const slot = FW.irrigation.nextSlot(r);
    return '<div class="plan-card">' +
      '<div class="plan-banner crop-' + esc(field.crop.crop_id) + '">' +
      '<div><h2>' + esc(field.name) + '</h2><span class="pill">' + FW.cropIcon(field.crop.crop_id, "xs") + esc(FW.fmt.name(crop)) + "</span></div>" +
      '<span class="tag ' + m.cls + '">' + FW.icon(m.icon) + esc(FW.t(m.key)) + "</span>" +
      '<svg class="banner-art" viewBox="0 0 200 60" preserveAspectRatio="none" aria-hidden="true"><path d="M0 40 Q50 10 100 35 T200 30 V60 H0Z" fill="rgba(255,255,255,.18)"/><path d="M0 50 Q60 30 120 48 T200 45 V60 H0Z" fill="rgba(255,255,255,.25)"/></svg>' +
      "</div>" +
      '<div class="tiles">' +
      '<div class="tile blue">' + FW.icon("droplet") + "<div><b>" + FW.fmt.litres(r.water_litres || r.base_water_litres) + " L</b><small>" + esc(FW.t("est_water_need")) + "</small></div></div>" +
      '<div class="tile amber">' + FW.icon("clock") + "<div><b>" + esc(FW.fmt.duration(r.duration_minutes || r.base_duration_minutes)) + "</b><small>" + esc(FW.t("rec_duration")) + "</small></div></div>" +
      '<div class="tile green">' + FW.icon("calendar") + "<div><b>" + esc(FW.fmt.dateTime(slot)) + "</b><small>" + esc(FW.t("rec_time")) + "</small></div></div>" +
      "</div></div>";
  }

  function timerSection(field, r) {
    const run = FW.store.runningSession(field.id);
    if (run) {
      const ended = Date.now() >= new Date(run.planned_end).getTime();
      return '<div class="timer-card ' + (ended ? "ended" : "running") + '" id="timerCard">' +
        '<div class="ring-wrap"><svg class="ring" viewBox="0 0 120 120"><circle class="ring-bg" cx="60" cy="60" r="54"/>' +
        '<circle class="ring-fg" id="ringFg" cx="60" cy="60" r="54" stroke-dasharray="' + RING + '" stroke-dashoffset="0"/></svg>' +
        '<div class="ring-center">' + FW.icon(ended ? "power" : "droplet", "ring-ic") + '<div class="ring-time" id="ringTime">--:--</div><small id="ringSub"></small></div></div>' +
        (ended
          ? '<p class="timer-msg alert">' + FW.icon("alert") + esc(FW.t("switch_off_now")) + "</p>"
          : '<p class="timer-msg">' + esc(FW.t("ends_at", { t: FW.fmt.time(run.planned_end) })) + " · " + esc(FW.t("water_so_far")) + ' <b id="soFar">0 L</b></p>') +
        '<div class="row gap wrap center">' +
        '<button class="btn btn-soft" id="tCall">' + FW.icon("phone-call") + esc(FW.t("call_me")) + "</button>" +
        '<button class="btn btn-soft" id="tExtend">' + FW.icon("plus") + esc(FW.t("add_10_min")) + "</button>" +
        '<button class="btn btn-danger btn-lg" id="tOff">' + FW.icon("power") + esc(FW.t("motor_off_done")) + "</button></div>" +
        '<button class="link muted" id="tCancel">' + esc(FW.t("cancel_run")) + "</button></div>";
    }
    const blocked = (r.decision === "POSTPONE" || r.decision === "SKIP") && !state.override;
    if (blocked) {
      return '<div class="timer-card idle">' +
        '<div class="notice warn">' + FW.icon("cloud-rain") + "<div><b>" + esc(FW.t(FW.ui.decisionMeta(r.decision).key)) + "</b><p>" + esc(FW.t("reason_" + r.reason, { rain: r.effective_rain_mm })) + "</p></div></div>" +
        '<button class="btn btn-ghost block" id="tOverride">' + esc(FW.t("irrigate_anyway")) + "</button></div>";
    }
    return '<div class="timer-card idle">' +
      '<div class="stepper-input"><button class="icon-btn" id="tMinus" aria-label="-5">' + FW.icon("minus") + "</button>" +
      '<div><b id="tMin">' + esc(FW.fmt.duration(state.minutes)) + "</b><small>" + esc(FW.t("planned_duration")) + "</small></div>" +
      '<button class="icon-btn" id="tPlus" aria-label="+5">' + FW.icon("plus") + "</button></div>" +
      '<button class="btn btn-primary btn-xl block pulse" id="tStart">' + FW.icon("play") + esc(FW.t("start_irrigation")) + "</button>" +
      "</div>";
  }

  function reminderText() {
    const names = (list) => list.map((x) => (x.self ? FW.t("you") : x.name)).join(", ");
    const ivr = FW.irrigation.ivrTargets(), sms = FW.irrigation.smsTargets();
    const parts = [FW.t("reminder_app_only")];
    if (sms.length) parts.push(FW.t("reminder_sms", { names: names(sms) }));
    if (ivr.length) parts.push(FW.t("reminder_call", { names: names(ivr) }));
    if ((sms.length || ivr.length) && !FW.api.linked()) parts.push(FW.t("reminder_needs_server"));
    const fam = FW.store.get().family.filter((m) => m.channel !== "app").length;
    if (fam) parts.push(FW.t("reminder_on_off"));
    return parts.join(" ");
  }

  function timeline(field) {
    const run = FW.store.runningSession(field.id);
    const last = FW.store.get().sessions.find((x) => x.field_id === field.id);
    const s = run || null;
    const done = !run && last && last.status === "completed" && Date.now() - new Date(last.ended_at) < 6 * 3600e3 ? last : null;
    const steps = [
      { k: "tl_plan", ic: "check", state: "done", t: FW.fmt.time(state.out.at) },
      { k: "tl_start", ic: "play", state: s || done ? "done" : "now", t: s ? FW.fmt.time(s.started_at) : done ? FW.fmt.time(done.started_at) : "--:--" },
      { k: "tl_running", ic: "timer", state: s ? "now" : done ? "done" : "", t: s ? FW.fmt.duration(s.planned_minutes) : done ? FW.fmt.duration(done.planned_minutes) : "--" },
      { k: "tl_off", ic: "power", state: done ? "done" : "", t: done ? FW.fmt.time(done.ended_at) : "--:--" },
    ];
    return '<div class="card"><div class="card-head"><h3>' + FW.icon("list") + esc(FW.t("timeline")) + "</h3></div>" +
      '<ol class="timeline">' + steps.map((x) => '<li class="' + x.state + '"><span class="tl-dot">' + FW.icon(x.ic) + "</span><b>" + esc(FW.t(x.k)) + "</b><small>" + esc(x.t) + "</small></li>").join("") + "</ol></div>";
  }

  function history(field) {
    const rows = FW.store.get().sessions.filter((x) => x.field_id === field.id && x.status !== "running").slice(0, 8);
    if (!rows.length) return '<div class="card"><div class="card-head"><h3>' + FW.icon("history") + esc(FW.t("irrigation_history")) + '</h3></div><p class="muted">' + esc(FW.t("no_history")) + "</p></div>";
    return '<div class="card"><div class="card-head"><h3>' + FW.icon("history") + esc(FW.t("irrigation_history")) + "</h3></div><ul class=\"history\">" + rows.map((x) => {
      const mins = x.ended_at ? Math.round((new Date(x.ended_at) - new Date(x.started_at)) / 60000) : x.planned_minutes;
      return '<li class="' + x.status + '">' + FW.icon(x.status === "completed" ? "check-circle" : "x") + "<div><b>" + esc(FW.fmt.dateTime(x.started_at)) + "</b><small>" +
        esc(FW.fmt.duration(mins)) + (x.estimated_litres ? " · ~" + FW.fmt.litres(x.estimated_litres * Math.min(1, mins / x.planned_minutes)) + " L" : "") + "</small></div>" +
        '<span class="tag ' + (x.status === "completed" ? "ok" : "muted") + '">' + esc(x.status === "completed" ? FW.t("via_" + (x.completed_via || "app")) : FW.t("cancelled")) + "</span></li>";
    }).join("") + "</ul></div>";
  }

  function renderBody(root) {
    const box = root.querySelector("#irrBody");
    if (!box || !state.out) return;
    const r = state.out.rec;
    box.innerHTML = '<div class="split-2"><div class="col">' + planCard(state.field, r) + timerSection(state.field, r) + "</div>" +
      '<div class="col">' + timeline(state.field) + history(state.field) + "</div></div>";
    bindBody(root);
    tick(root);
  }

  function bindBody(root) {
    const $ = (id) => root.querySelector(id);
    const field = state.field;
    const on = (id, fn) => { const el = $(id); if (el) el.addEventListener("click", fn); };
    on("#tMinus", () => { state.minutes = Math.max(5, state.minutes - 5); $("#tMin").textContent = FW.fmt.duration(state.minutes); });
    on("#tPlus", () => { state.minutes = Math.min(24 * 60, state.minutes + 5); $("#tMin").textContent = FW.fmt.duration(state.minutes); });
    on("#tOverride", () => { state.override = true; state.minutes = Math.max(5, state.out.rec.base_duration_minutes || 30); renderBody(root); });
    on("#tStart", async () => {
      const ok = await FW.ui.confirm(FW.t("confirm_motor_on"), FW.t("motor_is_on"));
      if (!ok) return;
      const r = state.out.rec;
      const litres = Math.round((r.pump_lpm || 400) * state.minutes);
      FW.irrigation.start(field, state.minutes, litres);
      FW.mascot.cheer(FW.t("mascot_started"));
      renderBody(root);
    });
    on("#tCall", async () => {
      const run = FW.store.runningSession(field.id);
      if (!run) return;
      const p = FW.store.get().profile;
      const btn = root.querySelector("#tCall");
      btn.disabled = true; btn.classList.add("loading");
      try { await FW.ivr.call({ name: p.name, phone: p.phone, language: p.language, self: true }, run); }
      finally { if (btn.isConnected) { btn.disabled = false; btn.classList.remove("loading"); } }
    });
    on("#tExtend", () => { const run = FW.store.runningSession(field.id); if (run) { FW.irrigation.extend(run, 10); renderBody(root); } });
    on("#tOff", () => { const run = FW.store.runningSession(field.id); if (run) { FW.irrigation.complete(run, "app"); renderBody(root); } });
    on("#tCancel", async () => {
      const run = FW.store.runningSession(field.id);
      if (run && (await FW.ui.confirm(FW.t("cancel_run_q"), FW.t("cancel_run"), true))) { FW.irrigation.cancel(run); renderBody(root); }
    });
  }

  function tick(root) {
    const run = state.field && FW.store.runningSession(state.field.id);
    const fg = root.querySelector("#ringFg");
    if (!run || !fg) return;
    const start = new Date(run.started_at).getTime(), end = new Date(run.planned_end).getTime(), now = Date.now();
    const total = end - start, left = end - now;
    const card = root.querySelector("#timerCard");
    if (left <= 0 && card && !card.classList.contains("ended")) return renderBody(root);
    fg.style.strokeDashoffset = String(RING * (1 - Math.max(0, Math.min(1, left / total))));
    root.querySelector("#ringTime").textContent = left > 0 ? FW.fmt.clock(left) : "00:00";
    root.querySelector("#ringSub").textContent = left > 0 ? FW.t("remaining") : FW.t("times_up");
    const soFar = root.querySelector("#soFar");
    if (soFar && run.estimated_litres) soFar.textContent = FW.fmt.litres(run.estimated_litres * Math.min(1, (now - start) / total)) + " L";
  }

  FW.screens.irrigation = {
    id: "irrigation",
    titleKey: "irr_title",
    subKey: "irr_sub",
    render(ctx) {
      const s = FW.store.get();
      const field = FW.store.field(ctx.params.id || s.activeFieldId);
      state.field = field;
      state.override = false;
      if (!field || !field.crop) return { body: '<div class="empty">' + FW.icon("sprout") + "<p>" + esc(FW.t("need_crop")) + '</p><a class="btn btn-primary" href="#/crop">' + esc(FW.t("step_crop")) + "</a></div>" };
      return {
        wide: true,
        actions: '<a class="icon-btn" href="#/water?id=' + esc(field.id) + '" aria-label="' + esc(FW.t("water_title")) + '">' + FW.icon("droplet") + "</a>" +
          '<a class="icon-btn" href="#/weather?id=' + esc(field.id) + '" aria-label="' + esc(FW.t("weather_title")) + '">' + FW.icon("cloud-sun") + "</a>",
        body: FW.ui.fieldPicker(s, field, "irrigation") + '<div id="irrBody"><div class="skeleton tall"></div><div class="skeleton"></div></div>',
        footer: ctx.onboarding ? '<button class="btn btn-primary btn-lg block" id="iNext">' + esc(FW.t("next_family")) + FW.icon("arrow-right") + "</button>" : "",
      };
    },
    async mount(root, ctx) {
      FW.ui.bindFieldPicker(root);
      const next = root.querySelector("#iNext");
      if (next) next.addEventListener("click", () => FW.router.go("family"));
      if (!state.field || !state.field.crop) return;
      const cached = FW.store.get().lastRec[state.field.id];
      state.out = cached || null;
      if (state.out) { state.minutes = Math.max(5, state.out.rec.duration_minutes || state.out.rec.base_duration_minutes || 30); renderBody(root); }
      const fresh = await FW.irrigation.recommend(state.field);
      if (!root.isConnected || !fresh) return;
      const firstLoad = !state.out;
      state.out = fresh;
      if (firstLoad || !FW.store.runningSession(state.field.id)) {
        state.minutes = Math.max(5, fresh.rec.duration_minutes || fresh.rec.base_duration_minutes || 30);
        renderBody(root);
      }
      state.offEvents = [
        FW.events.on("tick", () => tick(root)),
        FW.events.on("session-changed", () => renderBody(root)),
        FW.events.on("timer-ended", () => renderBody(root)),
        FW.events.on("session-extended", () => renderBody(root)),
      ];
    },
    unmount() {
      state.offEvents.forEach((off) => off());
      state.offEvents = [];
    },
  };
})();
