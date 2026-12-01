/* Dashboard (after onboarding) + My Fields list + Profile & settings. */
(function () {
  const esc = FW.esc;
  let offEvents = [];

  /** "R. Gokul" -> "Gokul": skip initials when greeting. */
  function firstName(name) {
    const parts = String(name || "").split(/\s+/).filter((p) => p.replace(/\./g, "").length > 1);
    return parts[0] || name || "";
  }

  function greeting() {
    const h = new Date().getHours();
    return FW.t(h < 12 ? "good_morning" : h < 17 ? "good_afternoon" : "good_evening");
  }

  function fieldCard(f) {
    const out = FW.store.get().lastRec[f.id];
    const run = FW.store.runningSession(f.id);
    const crop = f.crop ? FW.engine.crop(f.crop.crop_id) : null;
    let right = "";
    if (run) right = '<span class="status live"><i></i><span data-left="' + esc(run.id) + '">' + FW.fmt.clock(new Date(run.planned_end) - Date.now()) + "</span></span>";
    else if (out) { const m = FW.ui.decisionMeta(out.rec.decision); right = '<span class="tag ' + m.cls + '">' + FW.icon(m.icon) + esc(FW.t(m.key)) + "</span>"; }
    return '<a class="plan-row" href="#/irrigation?id=' + esc(f.id) + '">' +
      '<span class="plan-ic">' + (crop ? FW.cropIcon(f.crop.crop_id) : FW.icon("pin")) + "</span>" +
      '<div class="plan-info"><b>' + esc(f.name) + "</b><small>" + (crop ? esc(FW.fmt.name(crop)) + " · " : "") + FW.fmt.acres(f.area_acres) + " " + esc(FW.t("unit_acre")) + "</small>" +
      '<div class="plan-meta">' + (out && out.rec.water_litres > 0 ? '<span class="plan-nums">' + FW.icon("droplet") + FW.fmt.litres(out.rec.water_litres) + " L</span>" +
        '<span class="plan-nums">' + FW.icon("clock") + esc(FW.fmt.duration(out.rec.duration_minutes)) + "</span>" : "") + right + "</div>" +
      "</div>" + FW.icon("chevron-right", "chev") + "</a>";
  }

  FW.screens.home = {
    id: "home",
    titleKey: "app_name",
    render() {
      const s = FW.store.get();
      const run = FW.store.runningSession();
      const loc = FW.irrigation.fieldLocation(FW.store.field());
      const w = loc && s.weatherCache[loc.lat.toFixed(2) + "," + loc.lng.toFixed(2)];
      const today = w && FW.weather.upcoming(w.data)[0];
      const cur = w && w.data.current;
      return {
        wide: true,
        body:
          '<div class="home-hero">' +
          '<div class="hh-text"><p class="muted">' + esc(FW.fmt.date(new Date())) + "</p><h2>" + esc(greeting()) + ", " + esc(firstName(s.profile.name)) + "</h2>" +
          "<p>" + esc(FW.t("home_sub")) + "</p>" +
          (today ? '<a class="wx-mini" href="#/weather">' + FW.icon(FW.weatherIcon(cur ? cur.code : today.code)) + "<b>" + Math.round(cur && cur.temperature_c != null ? cur.temperature_c : today.tmax_c) + "°C</b><span>" +
            esc(FW.t(FW.weatherLabelKey(cur ? cur.code : today.code))) + " · " + esc(FW.t("rain_chance")) + " " + today.rain_prob + "%</span></a>" : "") +
          "</div>" + FW.mascot.html({ size: "md", say: FW.t("mascot_home"), tips: [FW.t("mascot_home"), FW.t("tip_morning"), FW.t("tip_rain"), FW.t("tip_save_water")] }) + "</div>" +
          (run ? '<a class="run-banner" href="#/irrigation?id=' + esc(run.field_id) + '"><span class="pulse-dot"></span><div><b>' + esc(FW.t("irrigating_field", { field: (FW.store.field(run.field_id) || {}).name || "" })) +
            '</b><small>' + esc(FW.t("remaining")) + ' <span data-left="' + esc(run.id) + '"></span></small></div>' + FW.icon("chevron-right") + "</a>" : "") +
          '<div class="split-2"><div class="col">' +
          '<div class="card"><div class="card-head"><h3>' + FW.icon("droplet") + esc(FW.t("todays_plan")) + '</h3><a class="link" href="#/field?new=1">' + FW.icon("plus") + esc(FW.t("add_field")) + "</a></div>" +
          (s.fields.length ? '<div class="plan-list">' + s.fields.map(fieldCard).join("") + "</div>" : '<p class="muted">' + esc(FW.t("no_fields")) + "</p>") + "</div>" +
          "</div><div class=\"col\">" +
          '<div class="quick">' + [
            ["fields", "pin", "qa_fields"], ["water", "droplet", "qa_water"], ["weather", "cloud-sun", "qa_weather"],
            ["irrigation", "timer", "qa_schedule"], ["family", "users", "qa_family"], ["family?tab=ivr", "phone-call", "qa_ivr"],
          ].map(([r, ic, k]) => '<a href="#/' + r + '" class="qa">' + FW.icon(ic) + "<span>" + esc(FW.t(k)) + "</span></a>").join("") + "</div>" +
          '<div class="card"><div class="card-head"><h3>' + FW.icon("history") + esc(FW.t("recent_activity")) + '</h3><a class="link" href="#/family?tab=activity">' + esc(FW.t("see_all")) + "</a></div>" +
          (s.activity.length ? '<ul class="feed compact">' + s.activity.slice(0, 4).map((x) => "<li><div><p>" + esc(x.text) + "</p><small>" + esc(FW.fmt.ago(x.t)) + "</small></div></li>").join("") + "</ul>" : '<p class="muted">' + esc(FW.t("no_activity")) + "</p>") +
          "</div></div></div>",
      };
    },
    mount(root) {
      FW.mascot.bind(root);
      const paintLeft = () => root.querySelectorAll("[data-left]").forEach((el) => {
        const run = FW.store.get().sessions.find((x) => x.id === el.dataset.left);
        if (run) el.textContent = FW.fmt.clock(new Date(run.planned_end) - Date.now());
      });
      paintLeft();
      offEvents = [FW.events.on("tick", paintLeft), FW.events.on("session-changed", () => FW.router.render())];
      // Keep weather + plans live: refresh stale ones now, every 10 min, and when the app comes back to the screen
      const refresh = () => {
        const s = FW.store.get();
        const stale = s.fields.filter((f) => f.crop && (!s.lastRec[f.id] || Date.now() - new Date(s.lastRec[f.id].at) > FW.weather.FRESH_MS));
        if (stale.length) Promise.all(stale.map((f) => FW.irrigation.recommend(f).catch(() => null))).then(() => {
          if (root.isConnected && FW.router.current() === "home") FW.router.render();
        });
      };
      refresh();
      const timer = setInterval(() => document.visibilityState === "visible" && refresh(), FW.weather.FRESH_MS);
      const onVisible = () => document.visibilityState === "visible" && refresh();
      document.addEventListener("visibilitychange", onVisible);
      offEvents.push(() => clearInterval(timer), () => document.removeEventListener("visibilitychange", onVisible));
    },
    unmount() { offEvents.forEach((f) => f()); offEvents = []; },
  };

  // -------------------------------------------------------------- My fields
  FW.screens.fields = {
    id: "fields",
    titleKey: "my_fields",
    render() {
      const s = FW.store.get();
      return {
        wide: true,
        body: (s.fields.length ? '<div class="field-cards">' + s.fields.map((f) => {
          const crop = f.crop && FW.engine.crop(f.crop.crop_id);
          const st = f.crop && FW.engine.stage(f.crop.crop_id, FW.irrigation.currentStage(f));
          return '<div class="card field-card"><div class="fc-top"><span class="plan-ic">' + (crop ? FW.cropIcon(f.crop.crop_id) : FW.icon("pin")) + "</span>" +
            "<div><h3>" + esc(f.name) + "</h3><small>" + FW.fmt.acres(f.area_acres) + " " + esc(FW.t("unit_acre")) + " · " + esc(FW.fmt.name(FW.engine.soil(f.soil_id))) + "</small></div></div>" +
            '<dl class="kv"><dt>' + esc(FW.t("crop")) + "</dt><dd>" + (crop ? esc(FW.fmt.name(crop)) + (f.crop.variety ? " (" + esc(f.crop.variety) + ")" : "") : "-") + "</dd>" +
            "<dt>" + esc(FW.t("growth_stage")) + "</dt><dd>" + (st ? esc(FW.fmt.name(st)) : "-") + "</dd>" +
            "<dt>" + esc(FW.t("irrigation_type")) + "</dt><dd>" + (f.crop ? esc(FW.fmt.name(FW.engine.method(f.crop.method_id))) : "-") + "</dd>" +
            "<dt>" + esc(FW.t("pump_title")) + "</dt><dd>" + (f.pump_lpm ? f.pump_lpm + " L/min" : "-") + "</dd>" +
            "<dt>" + esc(FW.t("boundary")) + "</dt><dd>" + (f.boundary ? FW.icon("check") + esc(FW.t("mapped")) : esc(FW.t("not_mapped"))) + "</dd></dl>" +
            '<div class="row gap wrap"><a class="btn btn-sm btn-soft" href="#/field?id=' + esc(f.id) + '">' + FW.icon("pin") + esc(FW.t("edit_field")) + "</a>" +
            '<a class="btn btn-sm btn-soft" href="#/crop?id=' + esc(f.id) + '">' + FW.icon("sprout") + esc(FW.t("edit_crop")) + "</a>" +
            '<a class="btn btn-sm btn-primary" href="#/irrigation?id=' + esc(f.id) + '">' + FW.icon("timer") + esc(FW.t("plan")) + "</a></div></div>";
        }).join("") + "</div>" : '<div class="empty">' + FW.icon("pin") + "<p>" + esc(FW.t("no_fields")) + "</p></div>"),
        footer: '<a class="btn btn-primary btn-lg block" href="#/field?new=1">' + FW.icon("plus") + esc(FW.t("add_field")) + "</a>",
      };
    },
  };

  // ---------------------------------------------------------------- Profile
  FW.screens.profile = {
    id: "profile",
    titleKey: "profile_title",
    render() {
      const s = FW.store.get(), p = s.profile;
      const linked = !!(s.auth && s.auth.token);
      return {
        wide: true,
        body: '<div class="split-2"><div class="col">' +
          '<div class="card profile-card"><span class="avatar lg">' + esc((p.name || "?").slice(0, 1).toUpperCase()) + "</span><div><h3>" + esc(p.name) + "</h3><small>+91 " + esc(p.phone) + "</small><small>" +
          esc([p.village, p.district].filter(Boolean).join(", ")) + '</small></div><a class="icon-btn" href="#/register" aria-label="' + esc(FW.t("edit")) + '">' + FW.icon("pencil") + "</a></div>" +
          '<div class="card"><div class="card-head"><h3>' + FW.icon("language") + esc(FW.t("app_language")) + "</h3></div>" +
          FW.ui.chips("plang", ["ta", "en", "kn", "ml"].map((l) => ({ value: l, label: FW.t("lang_" + l) })), s.lang) + "</div>" +
          '<div class="card"><div class="card-head"><h3>' + FW.icon("bell") + esc(FW.t("reminder_method")) + "</h3></div>" +
          FW.ui.chips("pch", [{ value: "app", label: FW.t("channel_app"), icon: FW.icon("bell") }, { value: "sms", label: FW.t("channel_sms"), icon: FW.icon("message") }, { value: "ivr", label: FW.t("channel_ivr"), icon: FW.icon("phone-call") }], p.reminder_channel, { cls: "chips-lg" }) +
          '<label class="switch row-switch"><input type="checkbox" id="pSound"' + (s.settings.sound ? " checked" : "") + "><span></span>" + esc(FW.t("sound_voice")) + "</label></div>" +
          "</div><div class=\"col\">" +
          '<div class="card"><div class="card-head"><h3>' + FW.icon("server") + esc(FW.t("cloud_server")) + "</h3>" +
          '<span class="tag ' + (linked ? "ok" : "muted") + '">' + esc(linked ? FW.t("account_linked") : FW.t("not_linked")) + "</span></div>" +
          FW.ui.field(FW.t("server_url"), '<input id="pApi" class="input" type="url" inputmode="url" placeholder="https://your-app.onrender.com/api" value="' + esc(s.settings.apiBase || FW.CONFIG.apiBase) + '">', { hint: FW.t("server_hint") }) +
          '<div class="row gap wrap"><button class="btn btn-soft" id="pTest">' + FW.icon("refresh") + esc(FW.t("test_connection")) + "</button>" +
          '<button class="btn btn-primary" id="pSync">' + FW.icon("cloud-check") + esc(FW.t("sync_now")) + "</button></div>" +
          '<p class="muted small" id="pSyncInfo">' + esc(s.sync.lastSyncAt ? FW.t("last_synced", { t: FW.fmt.ago(s.sync.lastSyncAt) }) : FW.t("never_synced")) +
          (s.sync.lastError ? " · " + esc(s.sync.lastError) : "") + "</p></div>" +
          '<div class="card account-card"><div class="card-head"><h3>' + FW.icon("user") + esc(FW.t("account")) + "</h3></div>" +
          '<p class="small">' + esc(linked ? FW.t("logged_in_as", { name: p.name, phone: p.phone }) : FW.api.base() ? FW.t("not_logged_in_cloud") : FW.t("phone_only_account")) + "</p>" +
          '<div class="row gap wrap">' +
          (linked ? '<button class="btn btn-soft" id="pPin">' + FW.icon("lock") + esc(FW.t("change_pin")) + "</button>" : "") +
          (!linked && FW.api.base() ? '<a class="btn btn-soft" href="#/login">' + FW.icon("log-in") + esc(FW.t("login")) + "</a>" : "") +
          '<button class="btn btn-danger" id="pLogout">' + FW.icon("log-out") + esc(FW.t("logout")) + "</button></div>" +
          (linked ? '<button class="link danger" id="pLogoutAll">' + FW.icon("log-out") + esc(FW.t("logout_all")) + "</button>" : "") +
          "</div>" +
          '<div class="card"><div class="card-head"><h3>' + FW.icon("info") + esc(FW.t("about")) + "</h3></div>" +
          '<p class="small">' + esc(FW.t("about_text")) + '</p><ul class="refs">' + FW.AGRONOMY.references.map((r) => "<li>" + esc(r) + "</li>").join("") + "</ul>" +
          '<p class="muted small">FarmWater 360 · v2.0 · data ' + esc(FW.AGRONOMY.version) + "</p></div>" +
          "</div></div>",
      };
    },
    mount(root) {
      const $ = (id) => root.querySelector(id);
      FW.ui.bindChips(root, "plang", (l) => { FW.store.update((s) => { s.lang = l; s.profile.language = l; }); FW.router.render(); });
      FW.ui.bindChips(root, "pch", (c) => FW.store.update((s) => { s.profile.reminder_channel = c; }));
      $("#pSound").addEventListener("change", (e) => FW.store.update((s) => { s.settings.sound = e.target.checked; }, { local: true }));
      const saveApi = () => {
        const v = $("#pApi").value.trim().replace(/\/+$/, "");
        FW.store.update((s) => { if (s.settings.apiBase !== v) { s.settings.apiBase = v; s.auth = s.auth && v ? s.auth : null; } }, { local: true });
      };
      $("#pTest").addEventListener("click", async () => {
        saveApi();
        try { const h = await FW.api.health(); FW.ui.toast(FW.t("server_ok", { db: h.database }), "ok"); }
        catch (e) { FW.ui.toast(FW.t("server_unreachable"), "error"); }
      });
      $("#pSync").addEventListener("click", async () => {
        saveApi();
        const s = FW.store.get();
        if (!s.auth && !s.pendingPin) return FW.screens.profile.pinSheet();
        const ok = await FW.sync.now();
        FW.ui.toast(ok ? FW.t("synced") : FW.t("sync_failed") + (FW.store.get().sync.lastError ? ": " + FW.store.get().sync.lastError : ""), ok ? "ok" : "error");
        FW.router.render();
      });
      $("#pLogout").addEventListener("click", async () => {
        if (FW.account.linked() && !(await FW.ui.confirm(FW.t("logout_q"), FW.t("logout")))) return;
        FW.account.logout(false);
      });
      const all = $("#pLogoutAll");
      if (all) all.addEventListener("click", async () => {
        if (await FW.ui.confirm(FW.t("logout_all_q"), FW.t("logout_all"), true)) FW.account.logout(true);
      });
      const pinBtn = $("#pPin");
      if (pinBtn) pinBtn.addEventListener("click", () => FW.screens.profile.changePinSheet());
    },
    changePinSheet() {
      const sh = FW.ui.sheet(
        FW.ui.field(FW.t("current_pin"), '<input id="cpOld" class="input pin" type="password" inputmode="numeric" maxlength="4">') +
        FW.ui.field(FW.t("new_pin"), '<input id="cpNew" class="input pin" type="password" inputmode="numeric" maxlength="4">') +
        FW.ui.field(FW.t("confirm_pin"), '<input id="cpNew2" class="input pin" type="password" inputmode="numeric" maxlength="4">') +
        '<button class="btn btn-primary block" id="cpGo">' + FW.icon("check") + esc(FW.t("change_pin")) + "</button>", { title: FW.t("change_pin") });
      const q = (id) => sh.el.querySelector(id);
      q("#cpGo").addEventListener("click", async (e) => {
        const o = q("#cpOld"), n = q("#cpNew"), n2 = q("#cpNew2");
        if (!/^\d{4}$/.test(o.value)) return FW.ui.setError(o, FW.t("err_pin"));
        FW.ui.setError(o, "");
        if (!/^\d{4}$/.test(n.value)) return FW.ui.setError(n, FW.t("err_pin"));
        FW.ui.setError(n, "");
        if (n.value !== n2.value) return FW.ui.setError(n2, FW.t("err_pin_match"));
        e.currentTarget.disabled = true;
        try { await FW.account.changePin(o.value, n.value); sh.close(); FW.ui.toast(FW.t("pin_changed"), "ok"); }
        catch (ex) { FW.ui.setError(o, ex.status === 401 ? FW.t("err_current_pin") : FW.account.errorText(ex)); q("#cpGo").disabled = false; }
      });
    },
    /** Linking an account needs the PIN (it's never stored after the account exists). */
    pinSheet() {
      const sh = FW.ui.sheet('<p class="muted">' + esc(FW.t("pin_needed")) + "</p>" +
        FW.ui.field(FW.t("pin"), '<input id="spPin" class="input pin" type="password" inputmode="numeric" maxlength="4">') +
        '<button class="btn btn-primary block" id="spGo">' + esc(FW.t("sync_now")) + "</button>", { title: FW.t("cloud_server") });
      sh.el.querySelector("#spGo").addEventListener("click", async () => {
        const pin = sh.el.querySelector("#spPin").value;
        if (!/^\d{4}$/.test(pin)) return FW.ui.setError(sh.el.querySelector("#spPin"), FW.t("err_pin"));
        FW.store.update((s) => { s.pendingPin = pin; }, { local: true });
        const ok = await FW.sync.now();
        sh.close();
        FW.ui.toast(ok ? FW.t("synced") : FW.t("sync_failed"), ok ? "ok" : "error");
        FW.router.render();
      });
    },
  };
})();
