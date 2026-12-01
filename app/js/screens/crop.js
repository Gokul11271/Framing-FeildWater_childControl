/* Step 4 - Crop & irrigation profile: crop, variety, planting date (auto stage), stage, method. */
(function () {
  const esc = FW.esc;
  let draft, fieldId;
  const METHOD_ICONS = { normal: "waves", furrow: "list", sprinkler: "droplets", drip: "droplet" };
  const today = () => new Date().toISOString().slice(0, 10);

  function stageInfo() {
    if (!draft.crop_id) return "";
    const crop = FW.engine.crop(draft.crop_id);
    if (draft.planting_date && draft.stage_auto !== false) {
      const day = FW.engine.daysSince(draft.planting_date);
      const st = FW.engine.stageForPlantingDate(draft.crop_id, draft.planting_date);
      draft.stage_id = st.id;
      const over = day > crop.duration_days;
      return '<div class="stage-auto ' + (over ? "warn" : "") + '">' + FW.icon(over ? "alert" : "calendar") +
        "<div><b>" + esc(FW.t("day_n", { n: Math.max(0, day) })) + " · " + esc(FW.fmt.name(st)) + "</b><small>" +
        esc(over ? FW.t("crop_over_duration", { d: crop.duration_days }) : FW.t("stage_auto_note")) + "</small></div></div>";
    }
    return "";
  }

  function stageChips() {
    if (!draft.crop_id) return "";
    const crop = FW.engine.crop(draft.crop_id);
    return FW.ui.chips("stage", crop.stages.map((st) => ({ value: st.id, label: FW.fmt.name(st), sub: FW.t("days_range", { a: st.from_day, b: st.to_day }) })), draft.stage_id, { cls: "chips-wrap chips-stage" });
  }

  function varietyChips() {
    if (!draft.crop_id) return "";
    const crop = FW.engine.crop(draft.crop_id);
    return FW.ui.chips("variety", crop.varieties.map((v) => ({ value: v, label: v })), draft.variety, { cls: "chips-wrap" });
  }

  function cropSection() {
    return '<div class="card" id="cropDetails"' + (draft.crop_id ? "" : " hidden") + ">" +
      '<div class="card-head"><h3>' + FW.icon("sprout") + esc(FW.t("variety")) + ' <em class="muted small">' + esc(FW.t("optional")) + "</em></h3></div>" +
      '<div id="varietyBox">' + varietyChips() + "</div>" +
      '<div class="card-head mt"><h3>' + FW.icon("calendar") + esc(FW.t("planting_date")) + "</h3></div>" +
      '<input id="cDate" class="input" type="date" max="' + today() + '" value="' + esc(draft.planting_date || "") + '">' +
      '<div id="stageAuto">' + stageInfo() + "</div>" +
      '<div class="card-head mt"><h3>' + FW.icon("leaf") + esc(FW.t("growth_stage")) + "</h3>" +
      '<label class="switch"><input type="checkbox" id="cManual"' + (draft.stage_auto === false || !draft.planting_date ? " checked" : "") + "><span></span>" + esc(FW.t("set_manually")) + "</label></div>" +
      '<div id="stageBox"' + (draft.stage_auto === false || !draft.planting_date ? "" : " hidden") + ">" + stageChips() + "</div></div>";
  }

  FW.screens.crop = {
    id: "crop",
    titleKey: "crop_title",
    subKey: "crop_sub",
    render(ctx) {
      const s = FW.store.get();
      const field = FW.store.field(ctx.params.id || s.activeFieldId);
      fieldId = field ? field.id : null;
      if (!field) return { body: '<div class="empty">' + FW.icon("pin") + "<p>" + esc(FW.t("no_fields")) + '</p><a class="btn btn-primary" href="#/field?new=1">' + esc(FW.t("add_field")) + "</a></div>" };
      draft = Object.assign({ crop_id: null, variety: null, planting_date: null, stage_id: null, stage_auto: true, method_id: "normal" }, field.crop || {});
      const soil = FW.engine.soil(field.soil_id);
      return {
        wide: true,
        body:
          (s.fields.length > 1 ? '<div class="field-tabs">' + s.fields.map((f) => '<button class="field-tab ' + (f.id === field.id ? "on" : "") + '" data-field="' + esc(f.id) + '">' +
            (f.crop ? FW.cropIcon(f.crop.crop_id, "xs") : FW.icon("pin")) + "<span>" + esc(f.name) + "</span></button>").join("") + "</div>" : "") +
          '<div class="summary-bar">' + FW.icon("pin") + "<b>" + esc(field.name) + "</b><span>" + FW.fmt.acres(field.area_acres) + " " + esc(FW.t("unit_acre")) + "</span><span>" +
          FW.icon("soil") + esc(FW.fmt.name(soil)) + '</span><a class="link" href="#/field?id=' + esc(field.id) + '">' + FW.icon("pencil") + esc(FW.t("edit")) + "</a></div>" +
          '<div class="split-2"><div class="col">' +
          '<div class="card"><div class="card-head"><h3>' + FW.icon("sprout") + esc(FW.t("select_crop")) + "</h3></div>" +
          '<div class="crop-grid" role="radiogroup">' + FW.AGRONOMY.crops.map((c) =>
            '<button type="button" role="radio" aria-checked="' + (c.id === draft.crop_id) + '" class="crop-card ' + (c.id === draft.crop_id ? "on" : "") + '" data-crop="' + c.id + '">' +
            FW.cropIcon(c.id) + "<span>" + esc(FW.fmt.name(c)) + '</span><i class="tick">' + FW.icon("check") + "</i></button>").join("") + "</div></div>" +
          '<div class="card"><div class="card-head"><h3>' + FW.icon("droplets") + esc(FW.t("irrigation_type")) + "</h3></div>" +
          FW.ui.chips("method", FW.AGRONOMY.methods.map((m) => ({ value: m.id, label: FW.fmt.name(m), icon: FW.icon(METHOD_ICONS[m.id]), sub: FW.t("efficiency_pct", { n: Math.round(m.efficiency * 100) }) })), draft.method_id, { cls: "chips-grid" }) +
          "</div></div>" +
          '<div class="col">' + cropSection() + FW.mascot.html({ size: "sm", say: FW.t("mascot_crop") }) + "</div></div>",
        footer: '<button class="btn btn-primary btn-lg block" id="cNext">' + esc(ctx.onboarding ? FW.t("next_water") : FW.t("save_see_water")) + FW.icon("arrow-right") + "</button>",
      };
    },

    mount(root) {
      if (!fieldId) return;
      FW.mascot.bind(root);
      const $ = (id) => root.querySelector(id);
      root.querySelectorAll("[data-field]").forEach((b) => b.addEventListener("click", () => FW.router.go("crop", { id: b.dataset.field })));

      const refreshCropParts = () => {
        $("#cropDetails").hidden = !draft.crop_id;
        $("#varietyBox").innerHTML = varietyChips();
        $("#stageBox").innerHTML = stageChips();
        $("#stageAuto").innerHTML = stageInfo();
        FW.ui.bindChips(root, "variety", (x) => (draft.variety = x));
        FW.ui.bindChips(root, "stage", (x) => (draft.stage_id = x));
      };

      $(".crop-grid").addEventListener("click", (e) => {
        const b = e.target.closest("[data-crop]");
        if (!b) return;
        root.querySelectorAll(".crop-card").forEach((x) => { x.classList.toggle("on", x === b); x.setAttribute("aria-checked", x === b); });
        if (draft.crop_id !== b.dataset.crop) { draft.crop_id = b.dataset.crop; draft.variety = null; draft.stage_id = null; }
        refreshCropParts();
        b.classList.add("bounce");
        setTimeout(() => b.classList.remove("bounce"), 500);
      });
      FW.ui.bindChips(root, "method", (x) => (draft.method_id = x));
      FW.ui.bindChips(root, "variety", (x) => (draft.variety = x));
      FW.ui.bindChips(root, "stage", (x) => (draft.stage_id = x));

      $("#cDate").addEventListener("change", (e) => {
        draft.planting_date = e.target.value || null;
        if (draft.planting_date && !$("#cManual").checked) draft.stage_auto = true;
        $("#stageAuto").innerHTML = stageInfo();
        $("#stageBox").innerHTML = stageChips();
        FW.ui.bindChips(root, "stage", (x) => (draft.stage_id = x));
      });
      $("#cManual").addEventListener("change", (e) => {
        draft.stage_auto = !e.target.checked;
        $("#stageBox").hidden = !e.target.checked && !!draft.planting_date;
        $("#stageAuto").innerHTML = stageInfo();
        $("#stageBox").innerHTML = stageChips();
        FW.ui.bindChips(root, "stage", (x) => (draft.stage_id = x));
      });

      $("#cNext").addEventListener("click", () => {
        if (!draft.crop_id) return FW.ui.toast(FW.t("err_crop"), "error");
        if (draft.planting_date && draft.planting_date > today()) return FW.ui.toast(FW.t("err_future_date"), "error");
        if (!draft.planting_date || draft.stage_auto === false) {
          if (!draft.stage_id) return FW.ui.toast(FW.t("err_stage"), "error");
          draft.stage_auto = false;
        }
        FW.store.update((s) => {
          const f = s.fields.find((x) => x.id === fieldId);
          f.crop = Object.assign({}, draft);
          s.activeFieldId = fieldId;
          delete s.lastRec[fieldId];
        });
        const crop = FW.engine.crop(draft.crop_id);
        FW.store.log("crop", FW.t("act_crop", { crop: FW.fmt.name(crop), field: FW.store.field(fieldId).name }));
        FW.router.go("water", { id: fieldId });
      });
    },
  };
})();
