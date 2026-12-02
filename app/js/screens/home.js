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

  /** Top-down "aerial" crop rows drawn in SVG (offline, no photos). Colour follows the crop. */
  const SCENE = { paddy: ["#7fae3c", "#5c8a24"], groundnut: ["#6f9a35", "#4e7420"], sugarcane: ["#8cb848", "#5f8f2a"], banana: ["#5f9a3a", "#3f7424"], cotton: ["#94ad55", "#6d8a35"] };
  function aerial(f, i) {
    const c = SCENE[f.crop && f.crop.crop_id] || ["#86a83a", "#5b7a22"];
    let rows = "";
    for (let x = -120; x < 520; x += 24) {
      rows += '<rect x="' + x + '" y="-120" width="15" height="460" rx="7" fill="' + c[0] + '"/>';
      for (let y = -110; y < 340; y += 11) rows += '<circle cx="' + (x + 7.5 + ((y / 11) % 2 ? 2 : -2)) + '" cy="' + y + '" r="5" fill="' + c[1] + '" opacity=".6"/>';
    }
    return '<svg class="aerial" viewBox="0 0 400 220" preserveAspectRatio="xMidYMid slice" aria-hidden="true">' +
      '<rect width="400" height="220" fill="#6a6232"/><g transform="rotate(' + (i % 2 ? 24 : -20) + ' 200 110)"><g class="aerial-rows">' + rows + "</g></g>" +
      '<path class="aerial-path" d="M-10 ' + (150 - i * 30) + ' Q200 ' + (110 + i * 20) + ' 410 ' + (60 + i * 25) + '" stroke="#c9a46a" stroke-width="10" fill="none" opacity=".85"/>' +
      '<rect class="aerial-shine" x="-200" y="0" width="120" height="220" fill="url(#shine)"/>' +
      '<defs><linearGradient id="shine" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".22"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs></svg>';
  }

  function fieldCard(f, i) {
    const out = FW.store.get().lastRec[f.id];
    const run = FW.store.runningSession(f.id);
    const crop = f.crop ? FW.engine.crop(f.crop.crop_id) : null;
    let badge = "";
    if (run) badge = '<span class="fx-badge live"><i></i><span data-left="' + esc(run.id) + '">' + FW.fmt.clock(new Date(run.planned_end) - Date.now()) + "</span></span>";
    else if (out) { const m = FW.ui.decisionMeta(out.rec.decision); badge = '<span class="fx-badge ' + m.cls + '">' + FW.icon(m.icon) + esc(FW.t(m.key)) + "</span>"; }
    return '<a class="fx-card" style="--i:' + i + '" href="#/irrigation?id=' + esc(f.id) + '">' + aerial(f, i) + badge +
      '<div class="fx-info"><span class="fx-ic">' + (crop ? FW.cropIcon(f.crop.crop_id) : FW.icon("pin")) + "</span>" +
      "<div><b>" + esc(f.name) + "</b><small>" + (crop ? esc(FW.fmt.name(crop)) + " · " : "") + FW.fmt.acres(f.area_acres) + " " + esc(FW.t("unit_acre")) + "</small>" +
      (out && out.rec.water_litres > 0 ? '<span class="fx-nums">' + FW.icon("droplet") + FW.fmt.litres(out.rec.water_litres) + " L · " + esc(FW.fmt.duration(out.rec.duration_minutes)) + "</span>" : "") +
      "</div></div></a>";
  }

  /** Header landscape: sun, coconut palms, hills with crop rows, a tractor and birds (SVG, offline). */
  function farmScene() {
    const palm = (x, y, h, sc) => '<g class="palm" style="transform-origin:' + x + "px " + y + 'px" transform="translate(' + x + " " + y + ") scale(" + sc + ')">' +
      '<path d="M0 0 Q4 ' + (-h / 2) + " 2 " + (-h) + '" stroke="#3a4f12" stroke-width="3" fill="none"/>' +
      '<g transform="translate(2 ' + (-h) + ')" fill="#3f5a14">' +
      '<path d="M0 0 Q-14 -8 -26 4 Q-12 -2 0 0Z"/><path d="M0 0 Q14 -8 26 4 Q12 -2 0 0Z"/><path d="M0 0 Q-6 -14 -20 -14 Q-8 -8 0 0Z"/>' +
      '<path d="M0 0 Q6 -14 20 -14 Q8 -8 0 0Z"/><path d="M0 0 Q-2 -12 0 -20 Q2 -12 0 0Z"/></g></g>';
    let rows = "";
    for (let i = -8; i <= 8; i++) rows += '<path d="M' + (200 + i * 10) + " 118 L" + (200 + i * 46) + ' 200" stroke="#8eaa43" stroke-width="2.4" opacity=".55"/>';
    return '<svg class="hh-scene" viewBox="0 0 400 200" preserveAspectRatio="xMidYMax slice" aria-hidden="true">' +
      '<defs><radialGradient id="hhSun"><stop offset="0" stop-color="#fff6c8"/><stop offset=".35" stop-color="#ffe08a" stop-opacity=".9"/><stop offset="1" stop-color="#ffe08a" stop-opacity="0"/></radialGradient>' +
      '<linearGradient id="hhFront" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7a9a32"/><stop offset="1" stop-color="#4a6219"/></linearGradient></defs>' +
      '<g class="hh-sun"><circle cx="318" cy="70" r="58" fill="url(#hhSun)"/><circle cx="318" cy="70" r="17" fill="#fff3c4"/></g>' +
      '<g class="hh-birds" fill="none" stroke="#2f3f0f" stroke-width="1.6" stroke-linecap="round" opacity=".55">' +
      '<path class="bird" d="M120 46 q5 -5 10 0 q5 -5 10 0"/><path class="bird b2" d="M146 34 q4 -4 8 0 q4 -4 8 0"/><path class="bird b3" d="M100 30 q3 -3 6 0 q3 -3 6 0"/></g>' +
      '<path d="M0 120 Q70 96 150 110 T300 102 T400 108 V200 H0Z" fill="#6f8f2b" opacity=".7"/>' +
      palm(52, 112, 46, 1) + palm(78, 116, 34, .8) + palm(352, 106, 40, .9) +
      '<path d="M0 132 Q110 112 220 122 T400 118 V200 H0Z" fill="url(#hhFront)"/>' +
      '<g class="hh-rows">' + rows + "</g>" +
      '<g class="hh-tractor"><g transform="translate(0 106)">' +
      '<rect x="8" y="2" width="22" height="10" rx="2" fill="#e0a032"/><rect x="20" y="-8" width="11" height="11" rx="1.5" fill="#e0a032"/>' +
      '<rect x="22" y="-6" width="7" height="6" fill="#fff6d6" opacity=".8"/><rect x="11" y="-4" width="2" height="7" fill="#3a2a10"/>' +
      '<circle cx="27" cy="13" r="6" fill="#2b2410"/><circle cx="27" cy="13" r="2.4" fill="#c9a46a"/>' +
      '<circle cx="11" cy="15" r="3.8" fill="#2b2410"/><circle cx="11" cy="15" r="1.4" fill="#c9a46a"/></g></g>' +
      "</svg>";
  }

  function weatherCard(s) {
    const loc = FW.irrigation.fieldLocation(FW.store.field());
    const w = loc && s.weatherCache[loc.lat.toFixed(2) + "," + loc.lng.toFixed(2)];
    const today = w && FW.weather.upcoming(w.data)[0];
    const cur = w && w.data.current;
    const place = [s.profile.village, s.profile.district].filter(Boolean).join(", ");
    if (!today) return '<a class="hw-card empty-wx" href="#/weather">' + FW.icon("cloud-sun", "hw-ic") + "<div><b>" + esc(FW.t("qa_weather")) + "</b><small>" + esc(place) + "</small></div>" + FW.icon("chevron-right") + "</a>";
    const code = cur ? cur.code : today.code;
    const temp = Math.round(cur && cur.temperature_c != null ? cur.temperature_c : today.tmax_c);
    const stat = (ic, val, label) => '<div class="hw-stat">' + FW.icon(ic) + "<b>" + val + "</b><small>" + esc(label) + "</small></div>";
    return '<a class="hw-card" href="#/weather">' +
      '<div class="hw-top"><span class="hw-place">' + FW.icon("pin") + esc(place || FW.t("qa_weather")) + "</span></div>" +
      '<div class="hw-main">' + FW.icon(FW.weatherIcon(code), "hw-ic") + '<div class="hw-temp">+' + temp + "<sup>°C</sup></div>" +
      '<div class="hw-cond">' + esc(FW.t(FW.weatherLabelKey(code))) + "</div></div>" +
      '<div class="hw-stats">' +
      stat("droplets", cur && cur.humidity_pct != null ? Math.round(cur.humidity_pct) + "%" : "-", FW.t("humidity")) +
      stat("cloud-rain", today.rain_prob != null ? today.rain_prob + "%" : "-", FW.t("rain_chance")) +
      stat("wind", cur && cur.wind_kmh != null ? Math.round(cur.wind_kmh) + " km/h" : "-", FW.t("wind")) +
      stat("sun", today.et0_mm != null ? today.et0_mm.toFixed(1) + " mm" : "-", "ET₀") +
      "</div></a>";
  }

  FW.screens.home = {
    id: "home",
    titleKey: "app_name",
    render() {
      const s = FW.store.get();
      const run = FW.store.runningSession();
      const quick = [["weather", "cloud-sun", "qa_weather"], ["water", "droplet", "qa_water"], ["irrigation", "timer", "qa_schedule"], ["family", "users", "qa_family"]];
      return {
        wide: true,
        body:
          '<section class="home-hero"><p class="hh-date">' + esc(FW.fmt.date(new Date())) + "</p>" +
          "<h2>" + esc(greeting()) + ", <b>" + esc(firstName(s.profile.name)) + "</b></h2>" +
          farmScene() + "</section>" +
          weatherCard(s) +
          (run ? '<a class="run-banner" href="#/irrigation?id=' + esc(run.field_id) + '"><span class="pulse-dot"></span><div><b>' + esc(FW.t("irrigating_field", { field: (FW.store.field(run.field_id) || {}).name || "" })) +
            '</b><small>' + esc(FW.t("remaining")) + ' <span data-left="' + esc(run.id) + '"></span></small></div>' + FW.icon("chevron-right") + "</a>" : "") +
          '<div class="quick">' + quick.map(([r, ic, k], i) => '<a href="#/' + r + '" class="qa" style="--i:' + i + '">' + FW.icon(ic) + "<span>" + esc(FW.t(k)) + "</span></a>").join("") + "</div>" +
          '<div class="sec-head"><h3>' + esc(FW.t("my_fields")) + '</h3><a class="link" href="#/field?new=1">' + FW.icon("plus") + esc(FW.t("add_field")) + "</a></div>" +
          (s.fields.length ? '<div class="fx-list">' + s.fields.map(fieldCard).join("") + "</div>" : '<a class="fx-empty" href="#/field?new=1">' + FW.icon("plus") + "<span>" + esc(FW.t("no_fields")) + "</span></a>"),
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
        body: (s.fields.length ? '<div class="field-cards">' + s.fields.map((f, i) => {
          const crop = f.crop && FW.engine.crop(f.crop.crop_id);
          const st = f.crop && FW.engine.stage(f.crop.crop_id, FW.irrigation.currentStage(f));
          return '<div class="card field-card"><div class="fc-banner">' + aerial(f, i) + "</div>" + '<div class="fc-top"><span class="plan-ic">' + (crop ? FW.cropIcon(f.crop.crop_id) : FW.icon("pin")) + "</span>" +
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
          FW.ui.chips("plang", ["ta", "en", "hi"].map((l) => ({ value: l, label: FW.t("lang_" + l) })), s.lang) + "</div>" +
          '<div class="card"><div class="card-head"><h3>' + FW.icon("bell") + esc(FW.t("reminder_method")) + "</h3></div>" +
          FW.ui.chips("pch", [{ value: "app", label: FW.t("channel_app"), icon: FW.icon("bell") }, { value: "sms", label: FW.t("channel_sms"), icon: FW.icon("message") }, { value: "ivr", label: FW.t("channel_ivr"), icon: FW.icon("phone-call") }], p.reminder_channel, { cls: "chips-lg" }) +
          '<label class="switch row-switch"><input type="checkbox" id="pSound"' + (s.settings.sound ? " checked" : "") + "><span></span>" + esc(FW.t("sound_voice")) + "</label></div>" +
          "</div><div class=\"col\">" +
          '<details class="card collapsible"><summary><span>' + FW.icon("server") + esc(FW.t("cloud_server")) + "</span>" +
          '<span class="tag ' + (linked ? "ok" : "muted") + '">' + esc(linked ? FW.t("account_linked") : FW.t("not_linked")) + "</span></summary><div class=\"collapsible-body\">" +
          FW.ui.field(FW.t("server_url"), '<input id="pApi" class="input" type="url" inputmode="url" placeholder="https://your-app.onrender.com/api" value="' + esc(s.settings.apiBase || FW.CONFIG.apiBase) + '">', { hint: FW.t("server_hint") }) +
          '<div class="row gap wrap"><button class="btn btn-soft" id="pTest">' + FW.icon("refresh") + esc(FW.t("test_connection")) + "</button>" +
          '<button class="btn btn-primary" id="pSync">' + FW.icon("cloud-check") + esc(FW.t("sync_now")) + "</button></div>" +
          '<p class="muted small" id="pSyncInfo">' + esc(s.sync.lastSyncAt ? FW.t("last_synced", { t: FW.fmt.ago(s.sync.lastSyncAt) }) : FW.t("never_synced")) +
          (s.sync.lastError ? " · " + esc(s.sync.lastError) : "") + "</p></div></details>" +
          '<div class="card account-card"><div class="card-head"><h3>' + FW.icon("user") + esc(FW.t("account")) + "</h3></div>" +
          '<p class="small">' + esc(linked ? FW.t("logged_in_as", { name: p.name, phone: p.phone }) : FW.api.base() ? FW.t("not_logged_in_cloud") : FW.t("phone_only_account")) + "</p>" +
          '<div class="row gap wrap">' +
          (linked ? '<button class="btn btn-soft" id="pPin">' + FW.icon("lock") + esc(FW.t("change_pin")) + "</button>" : "") +
          (!linked && FW.api.base() ? '<a class="btn btn-soft" href="#/login">' + FW.icon("log-in") + esc(FW.t("login")) + "</a>" : "") +
          '<button class="btn btn-danger" id="pLogout">' + FW.icon("log-out") + esc(FW.t("logout")) + "</button></div>" +
          (linked ? '<button class="link danger" id="pLogoutAll">' + FW.icon("log-out") + esc(FW.t("logout_all")) + "</button>" : "") +
          "</div>" +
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
