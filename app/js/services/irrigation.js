/*
 * Irrigation logic: recommendation per field, the manual-motor timer, end-of-timer
 * reminder, and the IVR call simulator (Mock IVR).
 *
 * FarmWater does not control the motor. The farmer switches it ON, presses
 * Start; the app times the run and reminds them (and family) to switch it OFF.
 */
(function () {
  const S = () => FW.store.get();

  function fieldLocation(field) {
    if (field && field.lat != null) return { lat: field.lat, lng: field.lng };
    const p = S().profile;
    if (p.lat != null) return { lat: p.lat, lng: p.lng };
    const d = FW.geo.findDistrict(p.district);
    return d ? { lat: d.lat, lng: d.lng } : null;
  }

  function currentStage(field) {
    const c = field.crop;
    if (c.planting_date && c.stage_auto !== false) {
      try { return FW.engine.stageForPlantingDate(c.crop_id, c.planting_date).id; } catch (e) { /* fall back */ }
    }
    return c.stage_id;
  }

  /** Compute today's recommendation for a field. Cloud engine when signed in and online, else on-device. */
  async function recommend(field, opts) {
    if (!field || !field.crop) return null;
    const loc = fieldLocation(field);
    const weather = loc ? await FW.weather.get(loc.lat, loc.lng, opts) : null;
    const stageId = currentStage(field);
    const input = {
      crop_id: field.crop.crop_id, stage_id: stageId, soil_id: field.soil_id, method_id: field.crop.method_id,
      area_acres: field.area_acres, pump_lpm: field.pump_lpm,
    };
    let rec = null, source = "device";
    if (S().auth && FW.api.base() && navigator.onLine) {
      try {
        rec = await FW.api.post("/water/calculate", {
          crop_id: input.crop_id, growth_stage: stageId, soil_type: input.soil_id, irrigation_type: input.method_id,
          area_acres: input.area_acres, pump_lpm: input.pump_lpm || null, lat: loc && loc.lat, lng: loc && loc.lng,
        }, { timeout: 6000 });
        source = "cloud";
      } catch (e) { rec = null; }
    }
    if (!rec) rec = FW.engine.calculate(Object.assign(input, FW.weather.engineInputs(weather)));
    const out = { rec, weather, source, stageId, at: new Date().toISOString() };
    FW.store.update((s) => { s.lastRec[field.id] = out; }, { local: true });
    return out;
  }

  /** Best time to start: 6 AM or 6 PM (cooler, less evaporation); mornings only on hot days. */
  function nextSlot(rec) {
    const now = new Date();
    const hot = rec && rec.advisories && rec.advisories.includes("irrigate_early_morning");
    const slots = [];
    for (let day = 0; day < 2; day++) {
      [6, 18].forEach((h) => {
        if (hot && h === 18) return;
        const d = new Date(now); d.setDate(d.getDate() + day); d.setHours(h, 0, 0, 0);
        slots.push(d);
      });
    }
    return slots.find((d) => d - now > -30 * 60000) || slots[slots.length - 1];
  }

  /** Everyone who gets an SMS when the timer ends (farmer if chosen + family on SMS). */
  function smsTargets() {
    const s = S();
    const out = [];
    if (s.profile.reminder_channel === "sms") out.push({ name: s.profile.name, phone: s.profile.phone, language: s.profile.language, self: true });
    s.family.filter((m) => m.channel === "sms").forEach((m) => out.push(m));
    return out;
  }

  function ivrTargets() {
    const s = S();
    const out = [];
    // The registered farmer is always called when the timer ends (the server does the same).
    if (s.profile.phone) out.push({ name: s.profile.name, phone: s.profile.phone, language: s.profile.language, self: true });
    s.family.filter((m) => m.channel === "ivr" && m.phone !== s.profile.phone).forEach((m) => out.push(m));
    return out;
  }

  // ----------------------------------------------------------------- timer
  function start(field, minutes, litres) {
    const now = new Date();
    const session = {
      id: FW.store.uid("s"), field_id: field.id, status: "running", started_at: now.toISOString(),
      planned_end: new Date(now.getTime() + minutes * 60000).toISOString(), planned_minutes: minutes,
      estimated_litres: litres || null, alerted: false,
    };
    FW.store.update((s) => { s.sessions.unshift(session); s.sessions = s.sessions.slice(0, 200); });
    FW.reminders.schedule(session, FW.t("notif_motor_off_title"), FW.t("notif_motor_off_body", { field: field.name }));
    FW.store.log("started", FW.t("act_started", { field: field.name, min: FW.fmt.duration(minutes) }));
    FW.sync.now();   // server must know about the run to call/SMS at the end, even if this phone goes offline
    FW.notify.askPermission();
    return session;
  }

  function extend(session, minutes) {
    FW.store.update((s) => {
      const x = s.sessions.find((y) => y.id === session.id);
      if (!x) return;
      const base = Math.max(new Date(x.planned_end).getTime(), Date.now());
      x.planned_end = new Date(base + minutes * 60000).toISOString();
      x.planned_minutes += minutes;
      x.alerted = false;
    });
    const x = S().sessions.find((y) => y.id === session.id);
    FW.alarm.stop();
    FW.reminders.schedule(x, FW.t("notif_motor_off_title"), FW.t("notif_motor_off_body", { field: (FW.store.field(x.field_id) || {}).name || "" }));
    FW.store.log("extended", FW.t("act_extended", { min: FW.fmt.duration(minutes) }));
  }

  function complete(session, via) {
    const field = FW.store.field(session.field_id) || { name: "" };
    FW.store.update((s) => {
      const x = s.sessions.find((y) => y.id === session.id);
      if (x && x.status === "running") { x.status = "completed"; x.ended_at = new Date().toISOString(); x.completed_via = via || "app"; }
    });
    FW.alarm.stop();
    FW.reminders.cancel(session);
    FW.store.log("completed", FW.t("act_completed", { field: field.name, via: (via || "app").toUpperCase() }));
    FW.mascot.cheer(FW.t("mascot_done"));
    FW.events.emit("session-changed");
    FW.sync.now();
    if ((via || "app") === "app") confirmCall();
  }

  /** Short "motor OFF recorded" call to the registered farmer after Motor OFF is tapped.
   *  (Family members on voice call get theirs from the server - sms_service.on_completed.) */
  function confirmCall() {
    const p = S().profile;
    if (!p.phone || !FW.api.realIvr()) return;
    FW.api.post("/ivr/call", { phone: p.phone, language: p.language || "ta", purpose: "motor_off_confirm" }, { timeout: 25000 })
      .then(() => FW.ui.toast(FW.t("ivr_real_placed", { name: p.name }), "ok"))
      .catch((e) => FW.ui.toast(e.offline ? FW.t("server_unreachable") : FW.t("ivr_failed", { err: e.message }), "error"));
  }

  function cancel(session) {
    FW.store.update((s) => {
      const x = s.sessions.find((y) => y.id === session.id);
      if (x && x.status === "running") { x.status = "cancelled"; x.ended_at = new Date().toISOString(); }
    });
    FW.alarm.stop();
    FW.reminders.cancel(session);
    FW.events.emit("session-changed");
  }

  function onTimerEnd(session) {
    const field = FW.store.field(session.field_id) || { name: "" };
    FW.store.update((s) => { const x = s.sessions.find((y) => y.id === session.id); if (x) x.alerted = true; }, { local: true });
    FW.alarm.start();
    FW.notify(FW.t("notif_motor_off_title"), FW.t("notif_motor_off_body", { field: field.name }));
    FW.store.log("reminder", FW.t("act_reminder", { field: field.name }));
    FW.mascot.alert(FW.t("notif_motor_off_title"));
    FW.events.emit("timer-ended", session);
    const sms = smsTargets();
    if (sms.length && FW.api.linked()) FW.store.log("reminder", FW.t("sms_reminder_sent", { names: sms.map((x) => x.name).join(", ") }));
    const targets = ivrTargets();
    if (!targets.length) return;
    if (FW.api.realIvr()) {
      // The cloud scheduler is already dialling these phones for this session.
      FW.ui.toast(FW.t("ivr_calling", { names: targets.map((x) => x.name).join(", ") }), "ok");
      FW.store.log("reminder", FW.t("ivr_calling", { names: targets.map((x) => x.name).join(", ") }));
    } else {
      FW.ivr.incoming(session, targets[0]);
    }
  }

  setInterval(() => {
    const s = S();
    for (const x of s.sessions) {
      if (x.status === "running" && !x.alerted && Date.now() >= new Date(x.planned_end).getTime()) onTimerEnd(x);
    }
    FW.events.emit("tick");
  }, 1000);

  FW.events.on("session-completed-remotely", (x) => {
    FW.alarm.stop();
    FW.store.log("completed", FW.t("act_completed", { field: (FW.store.field(x.field_id) || {}).name || "", via: "IVR" }));
    FW.events.emit("session-changed");
  });

  // ------------------------------------------------------------ mock IVR
  const ivr = {
    script(lang) { return FW.t("ivr_script", null, lang); },

    /**
     * Place a voice call. Signed in to the server -> the server calls (Twilio = real phone,
     * mock = recorded + on-screen keypad that reports to the server). Offline -> on-screen demo only.
     */
    async call(target, session) {
      if (!FW.api.linked()) return ivr.incoming(session, target);
      let res;
      try {
        const running = session && session.status === "running";
        if (running) await FW.sync.now();   // the server must know this run so key 1 can switch it off
        res = await FW.api.post("/ivr/call", { phone: target.phone, language: target.language || "ta",
          session_client_id: running ? session.id : null }, { timeout: 25000 });
      } catch (e) {
        FW.ui.toast(e.offline ? FW.t("server_unreachable") : FW.t("ivr_failed", { err: e.message }), "error");
        return null;
      }
      if (res.provider === "mock") return ivr.incoming(session, target, res.id);
      FW.store.update((s) => {
        s.ivrCalls.unshift({ id: res.id, server: true, name: target.name, phone: target.phone, language: res.language,
          at: new Date().toISOString(), status: res.call_status, response: null });
        s.ivrCalls = s.ivrCalls.slice(0, 40);
      }, { local: true });
      FW.ui.toast(FW.t("ivr_real_placed", { name: target.name }), "ok");
      // Pick up the keypress result (1 = motor off, 2 = +10 min) soon after the call
      [30, 60, 90, 150].forEach((sec) => setTimeout(() => FW.sync.now(), sec * 1000));
      return res;
    },

    /** Simulated incoming voice call (what a basic-phone farmer hears). */
    incoming(session, target, serverCallId) {
      const lang = target.language || "ta";
      const report = (digit) => {
        if (serverCallId && FW.api.linked()) FW.api.post("/ivr/webhook", { call_id: serverCallId, digit }).catch(() => {});
      };
      const call = { id: FW.store.uid("c"), session_id: session && session.id, name: target.name, phone: target.phone, language: lang,
        at: new Date().toISOString(), status: "ringing", response: null };
      FW.store.update((s) => { s.ivrCalls.unshift(call); s.ivrCalls = s.ivrCalls.slice(0, 40); }, { local: true });
      const setCall = (patch) => FW.store.update((s) => { const c = s.ivrCalls.find((y) => y.id === call.id); if (c) Object.assign(c, patch); }, { local: true });

      const sh = FW.ui.sheet(
        '<div class="call">' +
        '<div class="call-ring">' + FW.icon("phone-call") + "</div>" +
        '<p class="call-label">' + FW.esc(FW.t("ivr_incoming")) + "</p>" +
        '<h3 class="call-from">உழவன் நீர்வளம்</h3>' +
        '<p class="call-to">' + FW.esc(FW.t("ivr_to", { name: target.name, phone: target.phone })) + "</p>" +
        '<div class="call-script" hidden><p class="call-lang">' + FW.icon("volume") + FW.esc(FW.t("lang_" + lang)) + "</p><blockquote>" + FW.esc(ivr.script(lang)) + "</blockquote>" +
        '<div class="keypad">' +
        '<button class="key" data-digit="1"><b>1</b><span>' + FW.esc(FW.t("ivr_key1")) + "</span></button>" +
        '<button class="key" data-digit="2"><b>2</b><span>' + FW.esc(FW.t("ivr_key2")) + "</span></button>" +
        '<button class="key" data-digit="3"><b>3</b><span>' + FW.esc(FW.t("ivr_key3")) + "</span></button></div></div>" +
        '<div class="call-actions">' +
        '<button class="round-btn decline" data-decline aria-label="' + FW.esc(FW.t("ivr_decline")) + '">' + FW.icon("phone-off") + "</button>" +
        '<button class="round-btn answer" data-answer aria-label="' + FW.esc(FW.t("ivr_answer")) + '">' + FW.icon("phone") + "</button></div>" +
        '<p class="muted small center">' + FW.esc(FW.t("ivr_mock_note")) + "</p></div>",
        { cls: "sheet-call", dismissable: false });

      const el = sh.el;
      const end = (status, response) => { setCall({ status, response }); FW.stopSpeaking(); sh.close(); };
      el.querySelector("[data-decline]").addEventListener("click", () => {
        end("no_answer", null);
        FW.ui.toast(FW.t("ivr_missed"), "error");
      });
      el.querySelector("[data-answer]").addEventListener("click", () => {
        FW.alarm.stop();
        el.querySelector(".call").classList.add("answered");
        el.querySelector(".call-script").hidden = false;
        el.querySelector("[data-answer]").hidden = true;
        setCall({ status: "answered" });
        if (!FW.speak(ivr.script(lang), lang)) FW.ui.toast(FW.t("tts_read_text"));
      });
      el.querySelector(".keypad").addEventListener("click", (e) => {
        const k = e.target.closest("[data-digit]");
        if (!k) return;
        const d = k.dataset.digit;
        report(d);
        const live = session && S().sessions.find((y) => y.id === session.id);
        if (d === "1") {
          if (live && live.status === "running") complete(live, "ivr");
          end("completed", "1");
          FW.ui.toast(live ? FW.t("ivr_done1") : FW.t("ivr_test_ok", { n: 1 }), "ok");
        } else if (d === "2") {
          if (live && live.status === "running") extend(live, 10);
          end("completed", "2");
          FW.ui.toast(live ? FW.t("ivr_done2") : FW.t("ivr_test_ok", { n: 2 }), "ok");
        } else {
          FW.speak(ivr.script(lang), lang);
        }
      });
    },
  };

  FW.irrigation = { recommend, nextSlot, start, extend, complete, cancel, fieldLocation, currentStage, ivrTargets, smsTargets };
  FW.ivr = ivr;
})();
