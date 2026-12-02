/* Step 8 - Family monitoring & IVR voice alerts (+ activity feed). */
(function () {
  const esc = FW.esc;
  const RELATIONS = ["son", "daughter", "father", "mother", "grandfather", "spouse", "brother", "other"];
  const COLORS = ["#2e7d32", "#1565c0", "#ef6c00", "#6a1b9a", "#00838f", "#ad1457"];
  let tab = "family", offEvents = [];

  const initials = (n) => String(n || "?").trim().split(/\s+/).map((x) => x[0]).slice(0, 2).join("").toUpperCase();
  const color = (n) => COLORS[[...String(n)].reduce((a, c) => a + c.charCodeAt(0), 0) % COLORS.length];

  function liveCard() {
    const s = FW.store.get();
    const run = FW.store.runningSession();
    const field = run ? FW.store.field(run.field_id) : FW.store.field();
    const last = s.sessions.find((x) => x.status === "completed");
    const rec = field && s.lastRec[field.id] && s.lastRec[field.id].rec;
    let status;
    if (run) status = '<span class="status live"><i></i>' + esc(FW.t("status_irrigating")) + "</span>";
    else if (last) status = '<span class="status done">' + FW.icon("check-circle") + esc(FW.t("status_last", { t: FW.fmt.ago(last.ended_at) })) + "</span>";
    else status = '<span class="status idle">' + esc(FW.t("status_idle")) + "</span>";
    return '<div class="family-view"><div class="fv-head">' + FW.icon("eye") + "<b>" + esc(FW.t("what_family_sees")) + "</b></div>" +
      '<div class="fv-body"><div class="fv-farm"><span class="avatar" style="background:' + color(s.profile.name) + '">' + esc(initials(s.profile.name)) + "</span><div><b>" +
      esc(FW.t("farm_of", { name: s.profile.name })) + "</b><small>" + esc([s.profile.village, s.profile.district].filter(Boolean).join(", ")) + "</small></div></div>" +
      (field ? '<div class="fv-field">' + (field.crop ? FW.cropIcon(field.crop.crop_id, "xs") : "") + "<b>" + esc(field.name) + "</b>" + status + "</div>" : "") +
      (rec ? '<div class="fv-plan"><span>' + FW.icon("droplet") + FW.fmt.litres(rec.water_litres || rec.base_water_litres) + " L</span><span>" + FW.icon("clock") + esc(FW.fmt.duration(rec.duration_minutes || rec.base_duration_minutes)) + "</span>" +
        (run ? '<span id="fvLeft">' + FW.icon("timer") + "</span>" : "") + "</div>" : "") +
      "</div></div>";
  }

  function members() {
    const s = FW.store.get();
    if (!s.family.length) return '<div class="empty small">' + FW.icon("users") + "<p>" + esc(FW.t("no_family")) + "</p></div>";
    return '<ul class="members">' + s.family.map((m) =>
      '<li><span class="avatar" style="background:' + color(m.name) + '">' + esc(initials(m.name)) + "</span>" +
      '<div class="m-info"><b>' + esc(m.name) + "</b><small>" + esc(FW.t("rel_" + (m.relation || "other"))) + " · +91 " + esc(m.phone) + "</small>" +
      '<span class="verify-slot" data-vphone="' + esc(m.phone) + '" data-vname="' + esc(m.name) + '"></span>' +
      '<span class="tag ' + ({ ivr: "amber", sms: "info" }[m.channel] || "ok") + '">' + FW.icon({ ivr: "phone-call", sms: "message" }[m.channel] || "bell") +
      esc(m.channel === "ivr" ? FW.t("ivr_in_lang", { lang: FW.t("lang_" + m.language) }) : m.channel === "sms" ? FW.t("sms_in_lang", { lang: FW.t("lang_" + m.language) }) : FW.t("channel_app")) + "</span></div>" +
      '<div class="m-actions">' + (m.channel === "ivr" ? '<button class="icon-btn" data-call="' + esc(m.id) + '" aria-label="' + esc(FW.t("test_call")) + '">' + FW.icon("phone") + "</button>" : "") +
      (m.channel === "sms" ? '<button class="icon-btn" data-sms="' + esc(m.id) + '" aria-label="' + esc(FW.t("test_sms")) + '">' + FW.icon("message") + "</button>" : "") +
      '<button class="icon-btn" data-remove="' + esc(m.id) + '" aria-label="' + esc(FW.t("remove")) + '">' + FW.icon("trash") + "</button></div></li>").join("") + "</ul>";
  }

  // ---- Twilio trial: numbers must be verified once before calls/SMS reach them
  async function showVerification(box) {
    const slots = Array.from(box.querySelectorAll("[data-vphone]"));
    if (!slots.length || !FW.api.linked()) return;
    let res;
    try { res = await FW.api.get("/phone/verified?phones=" + encodeURIComponent(slots.map((s) => s.dataset.vphone).join(","))); }
    catch (e) { return; }
    if (!res.required) return;                       // upgraded Twilio or demo mode: nothing to do
    slots.forEach((slot) => {
      if (!slot.isConnected) return;
      const ok = res.verified[slot.dataset.vphone];
      slot.innerHTML = ok
        ? '<span class="tag ok vtag">' + FW.icon("check") + esc(FW.t("verified")) + "</span>"
        : '<button class="tag warn vtag" data-verify>' + FW.icon("alert") + esc(FW.t("verify_number")) + "</button>";
      const btn = slot.querySelector("[data-verify]");
      if (btn) btn.addEventListener("click", () => verifySheet(slot.dataset.vphone, slot.dataset.vname, () => showVerification(box)));
    });
  }

  async function verifySheet(phone, name, done) {
    let res;
    try { res = await FW.api.post("/phone/verify", { phone, name }, { timeout: 25000 }); }
    catch (e) { return FW.ui.toast(e.offline ? FW.t("server_unreachable") : e.message, "error"); }
    if (res.status === "verified") { FW.ui.toast(FW.t("verified_ok", { name }), "ok"); return done(); }
    if (res.status === "manual") {
      // Trial Twilio account: verification must be done on the Twilio website
      const sh = FW.ui.sheet(
        '<div class="verify-box">' + FW.icon("info", "verify-ic") +
        "<p>" + esc(FW.t("verify_manual", { name })) + "</p>" +
        '<div class="verify-num">' + esc(res.phone) + "</div>" +
        '<ol class="verify-steps"><li>' + esc(FW.t("vm_step1")) + "</li><li>" + esc(FW.t("vm_step2", { phone: res.phone })) +
        "</li><li>" + esc(FW.t("vm_step3")) + "</li></ol>" +
        '<a class="btn btn-primary" href="' + esc(res.url) + '" target="_blank" rel="noopener">' + esc(FW.t("open_twilio")) + " " + FW.icon("arrow-right") + "</a>" +
        '<button class="btn btn-ghost" data-close>' + esc(FW.t("done")) + "</button></div>",
        { title: FW.t("verify_number"), onClose: done });
      return sh;
    }
    const sh = FW.ui.sheet(
      '<div class="verify-box">' + FW.icon("phone-call", "verify-ic") +
      "<p>" + esc(FW.t("verify_calling", { name, phone: "+91 " + phone })) + "</p>" +
      '<div class="verify-code" aria-label="code">' + esc(res.code).split("").map((d) => "<span>" + d + "</span>").join("") + "</div>" +
      '<p class="muted small" id="vState">' + esc(FW.t("verify_waiting")) + "</p></div>",
      { title: FW.t("verify_number") });
    let tries = 0;
    const timer = setInterval(async () => {
      tries++;
      if (!sh.el.isConnected) return clearInterval(timer);
      try {
        const st = await FW.api.get("/phone/verified?phones=" + encodeURIComponent(phone));
        if (st.verified[phone]) {
          clearInterval(timer);
          sh.close();
          FW.ui.toast(FW.t("verified_ok", { name }), "ok");
          done();
        }
      } catch (e) { /* keep waiting */ }
      if (tries >= 36) { clearInterval(timer); const el = sh.el.querySelector("#vState"); if (el) el.textContent = FW.t("verify_timeout"); }
    }, 5000);
  }

  function familyTab() {
    return '<div class="split-2"><div class="col">' + liveCard() + FW.mascot.html({ size: "sm", say: FW.t("mascot_family") }) + "</div>" +
      '<div class="col"><div class="card"><div class="card-head"><h3>' + FW.icon("users") + esc(FW.t("family_members")) + "</h3>" +
      '<button class="btn btn-sm btn-soft" id="addMember">' + FW.icon("plus") + esc(FW.t("add")) + "</button></div>" + members() + "</div></div></div>";
  }

  function serverIvrHtml(st, calls) {
    if (!st) return '<p class="muted small">' + esc(FW.t("server_unreachable")) + "</p>";
    const state = st.provider === "mock" ? { cls: "muted", key: "ivr_srv_mock" }
      : st.ready ? { cls: "ok", key: "ivr_srv_ready" } : { cls: "bad", key: "ivr_srv_missing" };
    let html = '<div class="card-head"><h3>' + FW.icon("server") + esc(FW.t("ivr_server")) + '</h3><span class="tag ' + state.cls + '">' +
      esc(st.provider === "mock" ? "Mock" : "Twilio") + "</span></div>" +
      '<p class="small">' + esc(FW.t(state.key, { missing: (st.missing || []).join(", ") })) + "</p>" +
      (st.provider !== "mock" && !st.keypress_capture ? '<p class="small muted">' + esc(FW.t("ivr_no_public_url")) + "</p>" : "");
    if (calls && calls.length) {
      html += '<ul class="history">' + calls.slice(0, 8).map((c) => '<li class="' + (c.response === "1" ? "completed" : "") + '">' +
        FW.icon(c.call_status === "failed" ? "alert" : c.response ? "check-circle" : "phone") +
        "<div><b>+" + esc(String(c.phone).replace(/^\+/, "")) + " · " + esc(FW.t("lang_" + c.language)) + "</b><small>" + esc(FW.fmt.dateTime(c.created_at)) +
        (c.error ? " · " + esc(c.error) : "") + "</small></div>" +
        '<span class="tag ' + (c.call_status === "failed" ? "bad" : c.response ? "ok" : "muted") + '">' +
        esc(c.response ? FW.t("pressed_n", { n: c.response }) : FW.t("call_" + c.call_status)) + "</span></li>").join("") + "</ul>";
    }
    return html;
  }

  function ivrTab() {
    const s = FW.store.get();
    const lang = s.ivrPreviewLang || s.profile.language || "ta";
    const calls = s.ivrCalls.slice(0, 10);
    return '<div class="split-2"><div class="col">' +
      '<div class="card"><div class="card-head"><h3>' + FW.icon("volume") + esc(FW.t("ivr_message")) + "</h3></div>" +
      FW.ui.chips("ivrlang", ["ta", "en", "hi"].map((l) => ({ value: l, label: FW.t("lang_" + l) })), lang) +
      '<blockquote class="script" id="ivrScript">' + esc(FW.ivr.script(lang)) + "</blockquote>" +
      '<div class="row gap wrap"><button class="btn btn-soft" id="ivrPlay">' + FW.icon("volume") + esc(FW.t("play_message")) + "</button>" +
      '<button class="btn btn-primary" id="ivrSim">' + FW.icon("phone-call") + esc(FW.t(FW.api.realIvr() ? "test_call" : "simulate_call")) + "</button></div>" +
      "</div></div>" +
      '<div class="col">' + (FW.api.linked() ? '<div class="card" id="ivrServer"><p class="muted small">…</p></div>' : "") +
      '<div class="card"><div class="card-head"><h3>' + FW.icon("history") + esc(FW.t("call_history")) + "</h3></div>" +
      (calls.length ? '<ul class="history">' + calls.map((c) => '<li class="' + (c.response ? "completed" : "") + '">' + FW.icon(c.response ? "check-circle" : c.status === "no_answer" ? "phone-off" : "phone") +
        "<div><b>" + esc(c.name) + " · " + esc(FW.t("lang_" + c.language)) + "</b><small>" + esc(FW.fmt.dateTime(c.at)) + "</small></div>" +
        '<span class="tag ' + (c.response ? "ok" : "muted") + '">' + esc(c.response ? FW.t("pressed_n", { n: c.response }) : FW.t("call_" + c.status)) + "</span></li>").join("") + "</ul>"
        : '<p class="muted">' + esc(FW.t("no_calls")) + "</p>") + "</div></div></div>";
  }

  function activityTab() {
    const a = FW.store.get().activity;
    const ic = { started: "play", completed: "check-circle", reminder: "bell", extended: "plus", field: "pin", crop: "sprout", registered: "user", member: "users" };
    if (!a.length) return '<div class="empty">' + FW.icon("history") + "<p>" + esc(FW.t("no_activity")) + "</p></div>";
    return '<ul class="feed">' + a.map((x) => '<li class="k-' + esc(x.kind) + '"><span class="feed-ic">' + FW.icon(ic[x.kind] || "info") + "</span><div><p>" + esc(x.text) + "</p><small>" + esc(FW.fmt.ago(x.t)) + "</small></div></li>").join("") + "</ul>";
  }

  function addMemberSheet(root) {
    const v = { channel: "app", language: FW.store.get().profile.language || "ta" };
    const sh = FW.ui.sheet(
      FW.ui.field(FW.t("member_name"), '<input id="mName" class="input">') +
      '<div class="grid-2">' + FW.ui.field(FW.t("relation"), '<select id="mRel" class="input">' + RELATIONS.map((r) => '<option value="' + r + '">' + esc(FW.t("rel_" + r)) + "</option>").join("") + "</select>") +
      FW.ui.field(FW.t("mobile"), '<div class="input-group"><span class="prefix">+91</span><input id="mPhone" class="input" inputmode="numeric" maxlength="10"></div>') + "</div>" +
      '<span class="field-label">' + esc(FW.t("member_alerts_via")) + "</span>" +
      FW.ui.chips("mch", [{ value: "app", label: FW.t("channel_app"), icon: FW.icon("bell") }, { value: "sms", label: FW.t("channel_sms"), icon: FW.icon("message") }, { value: "ivr", label: FW.t("channel_ivr"), icon: FW.icon("phone-call") }], "app") +
      '<p class="field-hint">' + esc(FW.t("ivr_for_basic_phone")) + "</p>" +
      '<span class="field-label">' + esc(FW.t("call_language")) + "</span>" +
      FW.ui.chips("mlang", ["ta", "en", "hi"].map((l) => ({ value: l, label: FW.t("lang_" + l) })), v.language) +
      '<button class="btn btn-primary block mt" id="mSave">' + FW.icon("check") + esc(FW.t("save")) + "</button>", { title: FW.t("add_family_member") });
    FW.ui.bindChips(sh.el, "mch", (x) => (v.channel = x));
    FW.ui.bindChips(sh.el, "mlang", (x) => (v.language = x));
    const phone = sh.el.querySelector("#mPhone");
    phone.addEventListener("input", () => (phone.value = phone.value.replace(/\D/g, "")));
    sh.el.querySelector("#mSave").addEventListener("click", () => {
      const name = sh.el.querySelector("#mName").value.trim();
      if (name.length < 2) return FW.ui.setError(sh.el.querySelector("#mName"), FW.t("err_name"));
      if (!/^[6-9]\d{9}$/.test(phone.value)) return FW.ui.setError(phone, FW.t("err_phone"));
      FW.store.update((s) => s.family.push({ id: FW.store.uid("m"), name, relation: sh.el.querySelector("#mRel").value, phone: phone.value, channel: v.channel, language: v.language }));
      FW.store.log("member", FW.t("act_member", { name }));
      sh.close();
      paint(root);
    });
  }

  function paint(root) {
    const box = root.querySelector("#famBody");
    root.querySelectorAll(".seg button").forEach((b) => b.classList.toggle("on", b.dataset.tab === tab));
    box.innerHTML = tab === "family" ? familyTab() : tab === "ivr" ? ivrTab() : activityTab();
    if (tab === "family") showVerification(box);
    FW.mascot.bind(box);
    const $ = (id) => box.querySelector(id);
    if ($("#addMember")) $("#addMember").addEventListener("click", () => addMemberSheet(root));
    box.querySelectorAll("[data-remove]").forEach((b) => b.addEventListener("click", async () => {
      const m = FW.store.get().family.find((x) => x.id === b.dataset.remove);
      if (m && (await FW.ui.confirm(FW.t("remove_q", { name: m.name }), FW.t("remove"), true))) {
        FW.store.update((s) => { s.family = s.family.filter((x) => x.id !== m.id); });
        paint(root);
      }
    }));
    box.querySelectorAll("[data-sms]").forEach((b) => b.addEventListener("click", async () => {
      const m = FW.store.get().family.find((x) => x.id === b.dataset.sms);
      if (!FW.api.linked()) return FW.ui.toast(FW.t("sms_needs_server"), "error");
      b.disabled = true;
      try {
        const r = await FW.api.post("/sms/test", { phone: m.phone, language: m.language }, { timeout: 20000 });
        FW.ui.toast(r.provider === "mock" ? FW.t("sms_mock_sent") : FW.t("sms_sent", { name: m.name }), "ok");
      } catch (e) { FW.ui.toast(FW.t("sms_failed", { err: e.message }), "error"); }
      finally { b.disabled = false; }
    }));
    box.querySelectorAll("[data-call]").forEach((b) => b.addEventListener("click", () => {
      const m = FW.store.get().family.find((x) => x.id === b.dataset.call);
      FW.ivr.call(m, FW.store.runningSession()).then(() => paint(root));
    }));
    FW.ui.bindChips(box, "ivrlang", (l) => {
      FW.store.update((s) => { s.ivrPreviewLang = l; }, { local: true });
      $("#ivrScript").textContent = FW.ivr.script(l);
    });
    if ($("#ivrPlay")) $("#ivrPlay").addEventListener("click", () => {
      const l = FW.store.get().ivrPreviewLang || FW.store.get().profile.language;
      if (!FW.speak(FW.ivr.script(l), l)) FW.ui.toast(FW.t("tts_unavailable"), "error");
    });
    const srvBox = $("#ivrServer");
    if (srvBox && FW.api.linked()) {
      Promise.all([FW.api.get("/ivr/status").catch(() => null), FW.api.get("/ivr/history").catch(() => [])]).then(([st, calls]) => {
        if (!srvBox.isConnected) return;
        srvBox.innerHTML = serverIvrHtml(st, calls);
      });
    }
    if ($("#ivrSim")) $("#ivrSim").addEventListener("click", () => {
      const s = FW.store.get();
      const l = s.ivrPreviewLang || s.profile.language;
      const target = FW.irrigation.ivrTargets()[0] || { name: s.profile.name, phone: s.profile.phone, language: l };
      FW.ivr.call(Object.assign({}, target, { language: l }), FW.store.runningSession()).then(() => paint(root));
    });
  }

  FW.screens.family = {
    id: "family",
    titleKey: "family_title",
    subKey: "family_sub",
    render(ctx) {
      if (ctx.params.tab) tab = ctx.params.tab;
      return {
        wide: true,
        body: '<div class="seg" role="tablist">' +
          ["family", "ivr", "activity"].map((t) => '<button role="tab" data-tab="' + t + '" class="' + (t === tab ? "on" : "") + '">' + FW.icon({ family: "users", ivr: "phone-call", activity: "history" }[t]) + "<span>" + esc(FW.t("tab_" + t)) + "</span></button>").join("") +
          '</div><div id="famBody"></div>',
        footer: ctx.onboarding ? '<button class="btn btn-primary btn-lg block" id="finish">' + FW.icon("check") + esc(FW.t("finish_setup")) + "</button>" : "",
      };
    },
    mount(root) {
      paint(root);
      root.querySelector(".seg").addEventListener("click", (e) => {
        const b = e.target.closest("[data-tab]");
        if (b) { tab = b.dataset.tab; paint(root); }
      });
      const fin = root.querySelector("#finish");
      if (fin) fin.addEventListener("click", () => {
        FW.store.update((s) => { s.onboarded = true; });
        FW.ui.toast(FW.t("setup_done"), "ok");
        FW.router.go("home");
      });
      offEvents = [FW.events.on("session-changed", () => paint(root)), FW.events.on("tick", () => {
        const el = root.querySelector("#fvLeft"), run = FW.store.runningSession();
        if (el && run) el.innerHTML = FW.icon("timer") + FW.fmt.clock(new Date(run.planned_end) - Date.now());
      })];
    },
    unmount() { offEvents.forEach((f) => f()); offEvents = []; },
  };
})();
