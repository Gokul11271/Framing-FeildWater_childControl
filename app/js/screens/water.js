/* Step 5 - Water recommendation (FarmWater engine: area + crop + stage + soil + method + ET0). */
(function () {
  const esc = FW.esc;

  function fieldPicker(s, field, route) {
    if (s.fields.length < 2) return "";
    return '<div class="field-tabs">' + s.fields.filter((f) => f.crop).map((f) => '<button class="field-tab ' + (f.id === field.id ? "on" : "") + '" data-go="' + route + '" data-field="' + esc(f.id) + '">' +
      FW.cropIcon(f.crop.crop_id, "xs") + "<span>" + esc(f.name) + "</span></button>").join("") + "</div>";
  }
  FW.ui.fieldPicker = fieldPicker;
  FW.ui.bindFieldPicker = (root) => root.querySelectorAll("[data-field][data-go]").forEach((b) =>
    b.addEventListener("click", () => { FW.store.update((s) => { s.activeFieldId = b.dataset.field; }, { local: true }); FW.router.go(b.dataset.go, { id: b.dataset.field }); }));

  function body(field, out) {
    const r = out.rec;
    const crop = FW.engine.crop(r.crop_id), stage = FW.engine.stage(r.crop_id, r.stage_id), soil = FW.engine.soil(r.soil_id), method = FW.engine.method(r.method_id);
    const liveEt0 = out.weather && !out.weather.stale;
    const riskCls = { low: "ok", medium: "warn", high: "bad" }[r.waterlogging_risk];
    const noNeed = r.base_water_litres <= 0;
    return '<div class="split-2"><div class="col">' +
      '<div class="water-hero">' +
      '<div class="drop-anim" aria-hidden="true"><span class="ripple r1"></span><span class="ripple r2"></span>' + FW.icon("droplet", "drop") + "</div>" +
      (noNeed
        ? '<div class="big-num">0 <span>L</span></div><p class="hero-label">' + esc(FW.t("reason_" + r.reason)) + "</p>"
        : '<div class="big-num" data-count="' + r.base_water_litres + '">0 <span>L</span></div>' +
          '<p class="hero-label">' + esc(FW.t("est_requirement_for", { a: FW.fmt.acres(r.area_acres) })) + "</p>") +
      '<div class="hero-stats">' +
      '<div class="hs">' + FW.icon("clock") + "<b>" + esc(FW.fmt.duration(r.base_duration_minutes)) + "</b><small>" + esc(FW.t("motor_duration")) + "</small></div>" +
      '<div class="hs">' + FW.icon("calendar") + "<b>" + esc(r.interval_days ? FW.t("every_n_days", { n: r.interval_days }) : "-") + "</b><small>" + esc(FW.t("irrigation_interval")) + "</small></div>" +
      '<div class="hs">' + FW.icon("droplets") + "<b>" + r.gross_mm + " mm</b><small>" + esc(FW.t("water_depth")) + "</small></div>" +
      "</div></div>" +
      "</div>" +
      '<div class="col">' +
      (r.advisories.length ? '<div class="card"><div class="card-head"><h3>' + FW.icon("sparkle") + esc(FW.t("advice")) + "</h3></div>" +
        '<ul class="advice">' + r.advisories.map((a) => "<li>" + FW.icon("info") + "<span>" + esc(FW.t("adv_" + a)) + "</span></li>").join("") + "</ul></div>" : "") +
      "</div></div>";
  }

  function countUp(el) {
    const target = +el.dataset.count, t0 = performance.now(), dur = 900;
    const step = (t) => {
      const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3);
      el.innerHTML = FW.fmt.litres(target * e) + " <span>L</span>";
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  FW.screens.water = {
    id: "water",
    titleKey: "water_title",
    subKey: "water_sub",
    render(ctx) {
      const s = FW.store.get();
      const field = FW.store.field(ctx.params.id || s.activeFieldId);
      if (!field || !field.crop) return { body: '<div class="empty">' + FW.icon("sprout") + "<p>" + esc(FW.t("need_crop")) + '</p><a class="btn btn-primary" href="#/crop">' + esc(FW.t("step_crop")) + "</a></div>" };
      return {
        wide: true,
        actions: '<button class="icon-btn" id="wRefresh" aria-label="' + esc(FW.t("refresh")) + '">' + FW.icon("refresh") + "</button>",
        body: fieldPicker(s, field, "water") + '<div id="waterBody" data-field="' + esc(field.id) + '"><div class="skeleton tall"></div><div class="skeleton"></div></div>',
        footer: '<button class="btn btn-primary btn-lg block" id="wNext">' + FW.icon("cloud-sun") + esc(FW.t("check_weather")) + FW.icon("arrow-right") + "</button>",
      };
    },
    mount(root, ctx) {
      FW.ui.bindFieldPicker(root);
      const box = root.querySelector("#waterBody");
      if (!box) return;
      const field = FW.store.field(box.dataset.field);
      const load = async (force) => {
        try {
          const out = await FW.irrigation.recommend(field, { force });
          if (!root.isConnected) return;
          box.innerHTML = body(field, out);
          const n = box.querySelector("[data-count]");
          if (n) countUp(n);
        } catch (e) {
          box.innerHTML = '<div class="empty">' + FW.icon("alert") + "<p>" + esc(e.message) + "</p></div>";
        }
      };
      load(false);
      root.querySelector("#wRefresh").addEventListener("click", () => load(true));
      root.querySelector("#wNext").addEventListener("click", () => FW.router.go("weather", { id: field.id }));
    },
  };
})();
