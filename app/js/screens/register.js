/* Step 2 - Register & farmer profile (with live location for district/village). */
(function () {
  const esc = FW.esc;
  const RELATIONS = ["son", "daughter", "father", "mother", "grandfather", "spouse", "brother", "other"];

  const langOptions = () => ["ta", "en", "kn", "ml"].map((l) => ({ value: l, label: FW.t("lang_" + l) }));
  const channelOptions = () => [
    { value: "app", label: FW.t("channel_app"), icon: FW.icon("bell") },
    { value: "sms", label: FW.t("channel_sms"), icon: FW.icon("message") },
    { value: "ivr", label: FW.t("channel_ivr"), icon: FW.icon("phone-call") },
  ];

  function districtSelect(value) {
    return '<select id="rDistrict" class="input"><option value="">' + esc(FW.t("select_district")) + "</option>" +
      FW.AGRONOMY.districts.map((d) => '<option value="' + esc(d.name) + '"' + (d.name === value ? " selected" : "") + ">" + esc(d.name) + "</option>").join("") +
      (value && !FW.geo.findDistrict(value) ? '<option selected value="' + esc(value) + '">' + esc(value) + "</option>" : "") + "</select>";
  }

  FW.screens.register = {
    id: "register",
    titleKey: "reg_title",
    subKey: "reg_sub",
    render() {
      const s = FW.store.get(), p = s.profile;
      const fm = s.family[0] || {};
      const loc = p.lat != null
        ? '<span class="loc-ok">' + FW.icon("check-circle") + esc(FW.t("loc_found")) + " " + esc([p.village, p.district].filter(Boolean).join(", ")) + "</span>"
        : '<span class="muted">' + esc(FW.t("loc_help")) + "</span>";
      return {
        wide: true,
        body:
          '<div class="split-2">' +
          '<div class="col">' +
          '<div class="hero-mini">' + FW.mascot.html({ size: "sm", say: FW.t("mascot_register") }) + "</div>" +
          '<div class="card">' +
          FW.ui.field(FW.t("full_name"), '<input id="rName" class="input" autocomplete="name" value="' + esc(p.name) + '" placeholder="' + esc(FW.t("name_ph")) + '">', { icon: "user" }) +
          FW.ui.field(FW.t("mobile"), '<div class="input-group"><span class="prefix">+91</span><input id="rPhone" class="input" inputmode="numeric" maxlength="10" autocomplete="tel-national" value="' + esc(p.phone.replace(/^\+?91/, "")) + '" placeholder="98765 43210"></div>', { icon: "phone" }) +
          (s.auth ? "" : FW.ui.field(FW.t("pin"), '<input id="rPin" class="input pin" type="password" inputmode="numeric" maxlength="4" autocomplete="new-password" placeholder="••••">', { icon: "lock", hint: FW.t("pin_hint") })) +
          "</div>" +
          '<div class="card">' +
          '<div class="card-head"><h3>' + FW.icon("pin") + esc(FW.t("your_location")) + "</h3></div>" +
          '<button class="btn btn-soft block" id="rLocate">' + FW.icon("locate") + esc(FW.t("use_my_location")) + "</button>" +
          '<p class="loc-status" id="rLocStatus">' + loc + "</p>" +
          '<div class="grid-2">' + FW.ui.field(FW.t("district"), districtSelect(p.district)) +
          FW.ui.field(FW.t("village"), '<input id="rVillage" class="input" value="' + esc(p.village) + '" placeholder="' + esc(FW.t("village_ph")) + '">') + "</div>" +
          "</div></div>" +
          '<div class="col">' +
          '<div class="card">' +
          '<div class="card-head"><h3>' + FW.icon("language") + esc(FW.t("preferred_language")) + "</h3></div>" +
          FW.ui.chips("lang", langOptions(), p.language || s.lang) +
          '<div class="card-head mt"><h3>' + FW.icon("bell") + esc(FW.t("reminder_method")) + "</h3></div>" +
          FW.ui.chips("channel", channelOptions(), p.reminder_channel, { cls: "chips-lg" }) +
          '<p class="field-hint">' + esc(FW.t("reminder_hint")) + "</p>" +
          "</div>" +
          '<details class="card collapsible"' + (fm.name ? " open" : "") + '><summary><span>' + FW.icon("users") + esc(FW.t("add_family_optional")) + "</span>" + FW.icon("chevron-down", "chev") + "</summary>" +
          '<div class="collapsible-body">' +
          '<div class="grid-2">' + FW.ui.field(FW.t("member_name"), '<input id="fName" class="input" value="' + esc(fm.name || "") + '">') +
          FW.ui.field(FW.t("relation"), '<select id="fRel" class="input">' + RELATIONS.map((r) => '<option value="' + r + '"' + (fm.relation === r ? " selected" : "") + ">" + esc(FW.t("rel_" + r)) + "</option>").join("") + "</select>") + "</div>" +
          FW.ui.field(FW.t("mobile"), '<div class="input-group"><span class="prefix">+91</span><input id="fPhone" class="input" inputmode="numeric" maxlength="10" value="' + esc((fm.phone || "").replace(/^\+?91/, "")) + '"></div>') +
          '<span class="field-label">' + esc(FW.t("member_alerts_via")) + "</span>" +
          FW.ui.chips("fchannel", channelOptions(), fm.channel || "app") +
          "</div></details>" +
          (!s.auth ? '<p class="center muted">' + esc(FW.t("already_registered")) + ' <a class="link" href="#/login">' + esc(FW.t("login")) + "</a></p>" : "") +
          "</div></div>",
        footer: '<button class="btn btn-primary btn-lg block" id="rNext">' + esc(FW.t("continue")) + FW.icon("arrow-right") + "</button>",
      };
    },
    mount(root, ctx) {
      FW.mascot.bind(root);
      const v = { lang: FW.store.get().profile.language || FW.store.get().lang, channel: FW.store.get().profile.reminder_channel, fchannel: (FW.store.get().family[0] || {}).channel || "app", lat: FW.store.get().profile.lat, lng: FW.store.get().profile.lng };
      FW.ui.bindChips(root, "lang", (x) => (v.lang = x));
      FW.ui.bindChips(root, "channel", (x) => (v.channel = x));
      FW.ui.bindChips(root, "fchannel", (x) => (v.fchannel = x));
      const $ = (id) => root.querySelector(id);
      ["#rPhone", "#rPin", "#fPhone"].forEach((id) => { const el = $(id); if (el) el.addEventListener("input", () => (el.value = el.value.replace(/\D/g, ""))); });

      $("#rLocate").addEventListener("click", async (e) => {
        const btn = e.currentTarget;
        btn.disabled = true; btn.classList.add("loading");
        $("#rLocStatus").innerHTML = '<span class="muted">' + esc(FW.t("locating")) + "</span>";
        try {
          const pos = await FW.geo.current();
          v.lat = pos.lat; v.lng = pos.lng;
          const place = await FW.geo.reverse(pos.lat, pos.lng);
          const sel = $("#rDistrict");
          if (place.district) {
            if (!Array.from(sel.options).some((o) => o.value === place.district)) sel.add(new Option(place.district, place.district));
            sel.value = place.district;
          }
          if (place.village && !$("#rVillage").value) $("#rVillage").value = place.village;
          $("#rLocStatus").innerHTML = '<span class="loc-ok">' + FW.icon("check-circle") + esc(FW.t("loc_found")) + " " +
            esc([place.village, place.district].filter(Boolean).join(", ") || pos.lat.toFixed(4) + ", " + pos.lng.toFixed(4)) +
            ' <small>(±' + Math.round(pos.accuracy) + " m)</small></span>";
        } catch (err) {
          $("#rLocStatus").innerHTML = '<span class="err">' + FW.icon("alert") + esc(FW.geo.errorText(err.code)) + "</span>";
        } finally { btn.disabled = false; btn.classList.remove("loading"); }
      });



      $("#rNext").addEventListener("click", async (ev) => {
        const name = $("#rName").value.trim(), phone = $("#rPhone").value.trim(), pinEl = $("#rPin");
        if (name.length < 2) return FW.ui.setError($("#rName"), FW.t("err_name"));
        FW.ui.setError($("#rName"), "");
        if (!/^[6-9]\d{9}$/.test(phone)) return FW.ui.setError($("#rPhone"), FW.t("err_phone"));
        FW.ui.setError($("#rPhone"), "");
        if (pinEl && !/^\d{4}$/.test(pinEl.value)) return FW.ui.setError(pinEl, FW.t("err_pin"));
        if (pinEl) FW.ui.setError(pinEl, "");
        const district = $("#rDistrict").value;
        if (!district) return FW.ui.setError($("#rDistrict"), FW.t("err_district"));
        FW.ui.setError($("#rDistrict"), "");
        const fName = $("#fName").value.trim(), fPhone = $("#fPhone").value.trim();
        if (fName && !/^[6-9]\d{9}$/.test(fPhone)) { root.querySelector("details").open = true; return FW.ui.setError($("#fPhone"), FW.t("err_phone")); }
        if (v.lat == null) { const d = FW.geo.findDistrict(district); if (d) { v.lat = d.lat; v.lng = d.lng; } }

        const profile = { name, phone, district, village: $("#rVillage").value.trim(), language: v.lang, reminder_channel: v.channel, lat: v.lat, lng: v.lng };
        let created = null;
        if (pinEl) {
          const btn = ev.currentTarget;
          btn.disabled = true; btn.classList.add("loading");
          try { created = await FW.account.register(profile, pinEl.value); }
          catch (e) { FW.ui.toast(FW.account.errorText(e), "error"); return; }
          finally { btn.disabled = false; btn.classList.remove("loading"); }
          if (created === "exists") {
            FW.store.update((s) => { s.lastPhone = phone; }, { local: true });
            if (await FW.ui.confirm(FW.t("phone_exists_q"), FW.t("login"))) FW.router.go("login");
            return;
          }
        }
        FW.store.update((s) => {
          Object.assign(s.profile, profile);
          s.lang = v.lang;
          s.lastPhone = phone;
          if (pinEl && created === "deferred") s.pendingPin = pinEl.value;
          if (fName) {
            const existing = s.family[0];
            const m = { id: existing ? existing.id : FW.store.uid("m"), name: fName, relation: $("#fRel").value, phone: fPhone, channel: v.fchannel, language: v.lang };
            if (existing) s.family[0] = m; else s.family.push(m);
          }
        });
        FW.store.log("registered", FW.t("act_registered", { name }));
        FW.router.go(ctx.onboarding ? "field" : "profile");
      });
    }
  };
})();
