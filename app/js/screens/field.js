/*
 * Step 3 - Map & Field profile.
 * Live GPS location, search district/village, zoom, draw the field boundary by
 * tapping corners (or walking the boundary with GPS), automatic acreage, soil type,
 * pump capacity, multiple fields.
 */
(function () {
  const esc = FW.esc;
  const TN_CENTER = [11.1, 78.6];
  const HP = [{ hp: 1, lpm: 120 }, { hp: 2, lpm: 200 }, { hp: 3, lpm: 300 }, { hp: 5, lpm: 400 }, { hp: 7.5, lpm: 550 }, { hp: 10, lpm: 700 }];

  let accApi = null;
  let map, layers, polygon, vertexLayer, meMarker, meCircle, stopWatch, lastPos, drawing, points, editingId, draft;

  const soilOptions = (suggested) => FW.AGRONOMY.soils.map((s) => ({
    value: s.id, label: FW.fmt.name(s), sub: s.id === suggested ? FW.t("suggested") : "",
  }));

  function suggestedSoil() {
    const d = FW.geo.findDistrict(FW.store.get().profile.district);
    return d ? d.soil : "red_sandy_loam";
  }

  function blankDraft() {
    const n = FW.store.get().fields.length + 1;
    return { id: null, name: FW.t("field_default_name", { n }), area_acres: "", boundary: null, soil_id: suggestedSoil(), lat: null, lng: null, pump_lpm: 400, pump_hp: 5, crop: null };
  }

  function detailsSummary() {
    return esc(draft.name || "-") + " · " + (draft.area_acres ? esc(FW.fmt.acres(+draft.area_acres)) + " " + esc(FW.t("unit_acre")) : esc(FW.t("area_missing")));
  }
  function soilSummary(sugg) {
    const s = draft.soil_id && FW.AGRONOMY.soils.find((x) => x.id === draft.soil_id);
    return s ? esc(FW.fmt.name(s)) + (s.id === sugg ? ' <span class="tag ok">' + esc(FW.t("suggested")) + "</span>" : "") : esc(FW.t("tap_to_choose"));
  }
  function pumpSummary() {
    return (draft.pump_hp ? draft.pump_hp + " HP · " : "") + (draft.pump_lpm ? draft.pump_lpm + " L/min" : esc(FW.t("tap_to_choose")));
  }

  function fieldList(s) {
    if (!s.fields.length) return "";
    return '<div class="field-tabs" role="tablist">' + s.fields.map((f) =>
      '<button class="field-tab ' + (f.id === editingId ? "on" : "") + '" data-edit="' + esc(f.id) + '">' + FW.icon("pin") +
      "<span>" + esc(f.name) + "</span><small>" + FW.fmt.acres(f.area_acres) + " " + esc(FW.t("unit_acre")) + "</small></button>").join("") +
      '<button class="field-tab add ' + (!editingId ? "on" : "") + '" data-new>' + FW.icon("plus") + "<span>" + esc(FW.t("add_field")) + "</span></button></div>";
  }

  FW.screens.field = {
    id: "field",
    titleKey: "map_title",
    subKey: "map_sub",
    render(ctx) {
      const s = FW.store.get();
      const exists = (id) => id && s.fields.some((f) => f.id === id);
      if (ctx.params.new) editingId = null;
      else if (exists(ctx.params.id)) editingId = ctx.params.id;
      else editingId = exists(s.activeFieldId) ? s.activeFieldId : (s.fields[0] ? s.fields[0].id : null);
      const existing = editingId ? FW.store.field(editingId) : null;
      draft = existing ? JSON.parse(JSON.stringify(existing)) : blankDraft();
      if (draft.pump_hp == null) draft.pump_hp = (HP.find((h) => h.lpm === draft.pump_lpm) || {}).hp || null;
      const sugg = suggestedSoil();
      return {
        wide: true,
        body:
          '<div class="map-layout">' +
          '<div class="map-panel">' +
          '<div id="map" class="map" role="application" aria-label="' + esc(FW.t("map_title")) + '"></div>' +
          '<div class="map-search"><span class="ms-ic">' + FW.icon("search") + '</span><input id="mSearch" class="input" type="search" placeholder="' + esc(FW.t("search_place")) + '" autocomplete="off"><ul class="ms-results" id="mResults" hidden></ul></div>' +
          '<div class="map-tools">' +
          '<button class="map-btn" id="mLocate" title="' + esc(FW.t("my_location")) + '">' + FW.icon("locate") + "</button>" +
          '<button class="map-btn" id="mLayer" title="' + esc(FW.t("map_layer")) + '">' + FW.icon("layers") + "</button>" +
          '<button class="map-btn" id="mZoomIn" title="+">' + FW.icon("plus") + "</button>" +
          '<button class="map-btn" id="mZoomOut" title="-">' + FW.icon("minus") + "</button></div>" +
          '<div class="map-status" id="mStatus"></div>' +
          '<div class="draw-bar" id="drawBar">' +
          '<div class="draw-info"><span class="area-pill" id="areaPill">' + FW.icon("ruler") + '<b id="areaVal">0.00</b> ' + esc(FW.t("unit_acre")) + "</span>" +
          '<span class="muted small" id="drawHint">' + esc(FW.t("draw_hint_start")) + "</span></div>" +
          '<div class="draw-actions">' +
          '<button class="btn btn-sm btn-primary" id="dStart">' + FW.icon("polygon") + esc(FW.t("draw_boundary")) + "</button>" +
          '<button class="btn btn-sm btn-soft" id="dGps" hidden>' + FW.icon("locate") + esc(FW.t("add_my_position")) + "</button>" +
          '<button class="btn btn-sm btn-ghost" id="dUndo" hidden>' + FW.icon("undo") + esc(FW.t("undo")) + "</button>" +
          '<button class="btn btn-sm btn-ghost" id="dClear" hidden>' + FW.icon("trash") + esc(FW.t("clear")) + "</button>" +
          '<button class="btn btn-sm btn-primary" id="dDone" hidden>' + FW.icon("check") + esc(FW.t("done")) + "</button>" +
          "</div></div></div>" +

          '<div class="form-panel">' +
          fieldList(s) +
          '<div class="acc-list">' +
          FW.ui.acc("details", "pencil", FW.t("field_details"), detailsSummary(),
            FW.ui.field(FW.t("field_name"), '<input id="fName" class="input" value="' + esc(draft.name) + '">') +
            FW.ui.field(FW.t("area_acres"), '<div class="input-group"><input id="fArea" class="input" type="number" inputmode="decimal" min="0.01" step="0.01" value="' + esc(draft.area_acres) + '"><span class="suffix">' + esc(FW.t("unit_acre")) + "</span></div>"),
            !draft.area_acres) +
          FW.ui.acc("soil", "soil", FW.t("soil_type"), soilSummary(sugg),
            FW.ui.chips("soil", soilOptions(sugg), draft.soil_id, { cls: "chips-list" }), false) +
          FW.ui.acc("pump", "gauge", FW.t("pump_title"), pumpSummary(),
            FW.ui.chips("hp", HP.map((h) => ({ value: String(h.hp), label: h.hp + " HP" })), draft.pump_hp != null ? String(draft.pump_hp) : null, { cls: "chips-wrap" }) +
            FW.ui.field(FW.t("pump_flow"), '<div class="input-group"><input id="fFlow" class="input" type="number" inputmode="numeric" min="20" step="10" value="' + esc(draft.pump_lpm || "") + '"><span class="suffix">L/min</span></div>') +
            '<button class="link" id="fMeasure">' + FW.icon("timer") + esc(FW.t("measure_flow")) + "</button>", false) +
          "</div>" +
          (editingId && !ctx.onboarding ? '<button class="btn btn-ghost danger block" id="fDelete">' + FW.icon("trash") + esc(FW.t("delete_field")) + "</button>" : "") +
          "</div></div>",
        footer: '<button class="btn btn-primary btn-lg block" id="fSave">' + esc(ctx.onboarding ? FW.t("save_continue") : FW.t("save_field")) + FW.icon(ctx.onboarding ? "arrow-right" : "check") + "</button>",
      };
    },

    mount(root, ctx) {
      const $ = (id) => root.querySelector(id);
      points = draft.boundary ? draft.boundary.coordinates[0].slice(0, -1).map(([lng, lat]) => ({ lat, lng })) : [];
      drawing = false;

      const acc = FW.ui.bindAcc(root);
      accApi = acc;
      const sugg = suggestedSoil();
      FW.ui.bindChips(root, "soil", (x) => {
        draft.soil_id = x;
        acc.summary("soil", soilSummary(sugg));
        setTimeout(() => acc.close("soil"), 250);   // picked -> fold away
      });
      FW.ui.bindChips(root, "hp", (x) => {
        draft.pump_hp = +x;
        draft.pump_lpm = (HP.find((h) => h.hp === +x) || {}).lpm;
        $("#fFlow").value = draft.pump_lpm;
        acc.summary("pump", pumpSummary());
      });
      $("#fFlow").addEventListener("input", (e) => {
        draft.pump_lpm = +e.target.value || null;
        draft.pump_hp = (HP.find((h) => h.lpm === draft.pump_lpm) || {}).hp || null;
        acc.summary("pump", pumpSummary());
      });
      $("#fArea").addEventListener("input", (e) => { draft.area_acres = e.target.value; acc.summary("details", detailsSummary()); });
      $("#fName").addEventListener("input", (e) => { draft.name = e.target.value; acc.summary("details", detailsSummary()); });
      $("#fMeasure").addEventListener("click", measureSheet);

      root.querySelectorAll("[data-edit]").forEach((b) => b.addEventListener("click", () => FW.router.go("field", { id: b.dataset.edit })));
      const nb = root.querySelector("[data-new]");
      if (nb) nb.addEventListener("click", () => FW.router.go("field", { new: 1 }));
      const del = $("#fDelete");
      if (del) del.addEventListener("click", async () => {
        if (!(await FW.ui.confirm(FW.t("delete_field_q", { name: draft.name }), FW.t("delete"), true))) return;
        FW.store.update((s) => {
          s.fields = s.fields.filter((f) => f.id !== editingId);
          s.sessions = s.sessions.filter((x) => x.field_id !== editingId);
          if (s.activeFieldId === editingId) s.activeFieldId = s.fields[0] ? s.fields[0].id : null;
        });
        editingId = undefined;
        FW.router.go("fields");
      });

      $("#fSave").addEventListener("click", () => save(root, ctx));
      initMap(root);
    },

    unmount() {
      if (stopWatch) stopWatch();
      stopWatch = null;
      if (map) map.remove();
      map = meMarker = meCircle = polygon = null;
    },
  };

  // ------------------------------------------------------------------ save
  function save(root, ctx) {
    const $ = (id) => root.querySelector(id);
    const name = $("#fName").value.trim();
    const area = parseFloat($("#fArea").value);
    const openSec = (id) => { const sec = root.querySelector('[data-acc="' + id + '"]'); if (sec && !sec.classList.contains("open")) sec.querySelector(".acc-head").click(); };
    if (!name) { openSec("details"); return FW.ui.setError($("#fName"), FW.t("err_field_name")); }
    FW.ui.setError($("#fName"), "");
    if (!(area > 0)) { openSec("details"); FW.ui.toast(FW.t("err_area"), "error"); return FW.ui.setError($("#fArea"), FW.t("err_area")); }
    FW.ui.setError($("#fArea"), "");
    if (!draft.soil_id) { openSec("soil"); return FW.ui.toast(FW.t("err_soil"), "error"); }
    const flow = parseFloat($("#fFlow").value);

    const boundary = points.length >= 3
      ? { type: "Polygon", coordinates: [points.concat([points[0]]).map((p) => [+p.lng.toFixed(6), +p.lat.toFixed(6)])] }
      : null;
    const c = points.length >= 3 ? FW.geo.centroid(points) : lastPos || (map ? map.getCenter() : null);
    const record = Object.assign({}, draft, {
      id: draft.id || FW.store.uid("f"), name, area_acres: Math.round(area * 100) / 100, boundary,
      lat: c ? +c.lat.toFixed(6) : null, lng: c ? +c.lng.toFixed(6) : null, pump_lpm: flow > 0 ? flow : null,
    });
    const isNew = !draft.id;
    FW.store.update((s) => {
      const i = s.fields.findIndex((f) => f.id === record.id);
      if (i >= 0) s.fields[i] = record; else s.fields.push(record);
      s.activeFieldId = record.id;
      if (s.profile.lat == null && record.lat != null) { s.profile.lat = record.lat; s.profile.lng = record.lng; }
    });
    FW.store.log("field", FW.t(isNew ? "act_field_added" : "act_field_updated", { name }));
    editingId = record.id;
    FW.ui.toast(FW.t("field_saved"), "ok");
    if (ctx.onboarding || isNew || !record.crop) FW.router.go("crop", { id: record.id });
    else FW.router.go("fields");
  }

  function measureSheet() {
    const sh = FW.ui.sheet(
      '<p class="muted">' + esc(FW.t("measure_text")) + "</p>" +
      '<div class="grid-2">' +
      FW.ui.field(FW.t("container_litres"), '<input id="mL" class="input" type="number" inputmode="numeric" value="20">') +
      FW.ui.field(FW.t("seconds_to_fill"), '<input id="mS" class="input" type="number" inputmode="decimal" placeholder="3">') + "</div>" +
      '<p class="measure-out" id="mOut"></p><button class="btn btn-primary block" id="mUse">' + esc(FW.t("use_value")) + "</button>",
      { title: FW.t("measure_flow") });
    const calc = () => {
      const l = +sh.el.querySelector("#mL").value, sec = +sh.el.querySelector("#mS").value;
      const lpm = l > 0 && sec > 0 ? Math.round((l / sec) * 60) : 0;
      sh.el.querySelector("#mOut").textContent = lpm ? lpm + " L/min" : "";
      return lpm;
    };
    sh.el.addEventListener("input", calc);
    sh.el.querySelector("#mUse").addEventListener("click", () => {
      const lpm = calc();
      if (!lpm) return;
      draft.pump_lpm = lpm;
      document.getElementById("fFlow").value = lpm;
      sh.close();
    });
  }

  // ------------------------------------------------------------------- map
  function initMap(root) {
    const status = root.querySelector("#mStatus");
    const setStatus = (html, cls) => { status.innerHTML = html; status.className = "map-status " + (cls || "") + (html ? " show" : ""); };

    if (!window.L) {
      root.querySelector(".map").innerHTML = '<div class="map-fallback">' + FW.icon("wifi-off") + "<p>" + esc(FW.t("map_unavailable")) + "</p></div>";
      return;
    }
    map = L.map(root.querySelector("#map"), { zoomControl: false, attributionControl: true, tap: true }).setView(TN_CENTER, 7);
    layers = {
      sat: L.layerGroup([
        L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", { maxZoom: 19, attribution: "Imagery &copy; Esri" }),
        L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}", { maxZoom: 19 }),
      ]),
      street: L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "&copy; OpenStreetMap" }),
    };
    let current = "sat";
    layers.sat.addTo(map);
    let tileErrors = 0;
    layers.sat.eachLayer((l) => l.on("tileerror", () => { if (++tileErrors === 4) setStatus(FW.icon("wifi-off") + esc(FW.t("tiles_offline")), "warn"); }));

    vertexLayer = L.layerGroup().addTo(map);
    redraw();

    // Initial view: saved boundary > saved field point > live GPS > profile/district > Tamil Nadu
    const p = FW.store.get().profile;
    if (points.length >= 3) map.fitBounds(L.latLngBounds(points.map((x) => [x.lat, x.lng])), { padding: [40, 40] });
    else if (draft.lat != null) map.setView([draft.lat, draft.lng], 17);
    else if (p.lat != null) map.setView([p.lat, p.lng], 15);

    startLiveLocation(points.length < 3 && draft.lat == null, setStatus);

    const $ = (id) => root.querySelector(id);
    $("#mZoomIn").addEventListener("click", () => map.zoomIn());
    $("#mZoomOut").addEventListener("click", () => map.zoomOut());
    $("#mLayer").addEventListener("click", () => {
      map.removeLayer(layers[current]);
      current = current === "sat" ? "street" : "sat";
      layers[current].addTo(map);
      FW.ui.toast(FW.t(current === "sat" ? "layer_sat" : "layer_street"));
    });
    $("#mLocate").addEventListener("click", () => {
      if (lastPos) map.setView([lastPos.lat, lastPos.lng], Math.max(map.getZoom(), 17));
      else startLiveLocation(true, setStatus);
    });

    map.on("click", (e) => {
      if (!drawing) return;
      points.push({ lat: e.latlng.lat, lng: e.latlng.lng });
      redraw();
    });

    $("#dStart").addEventListener("click", () => setDrawing(true, root));
    $("#dDone").addEventListener("click", () => {
      if (points.length < 3) return FW.ui.toast(FW.t("draw_need3"), "error");
      setDrawing(false, root);
      map.fitBounds(polygon.getBounds(), { padding: [40, 40] });
    });
    $("#dUndo").addEventListener("click", () => { points.pop(); redraw(); });
    $("#dClear").addEventListener("click", () => { points = []; redraw(); });
    $("#dGps").addEventListener("click", async () => {
      try {
        const pos = lastPos && Date.now() - lastPos.t < 10000 ? lastPos : await FW.geo.current();
        points.push({ lat: pos.lat, lng: pos.lng });
        redraw();
        map.panTo([pos.lat, pos.lng]);
      } catch (err) { FW.ui.toast(FW.geo.errorText(err.code), "error"); }
    });

    bindSearch(root);
    setTimeout(() => map && map.invalidateSize(), 250);
  }

  function startLiveLocation(recenter, setStatus) {
    if (stopWatch) stopWatch();
    setStatus(FW.icon("locate") + esc(FW.t("locating")), "");
    let first = true;
    stopWatch = FW.geo.watch((pos) => {
      if (!map) return;
      lastPos = Object.assign({ t: Date.now() }, pos);
      const ll = [pos.lat, pos.lng];
      if (!meMarker) {
        meMarker = L.marker(ll, { icon: L.divIcon({ className: "me-dot", html: "<span></span>", iconSize: [22, 22] }), interactive: false, zIndexOffset: 1000 }).addTo(map);
        meCircle = L.circle(ll, { radius: pos.accuracy, color: "#1e88e5", weight: 1, fillOpacity: 0.12, interactive: false }).addTo(map);
      } else {
        meMarker.setLatLng(ll).addTo(map);
        meCircle.setLatLng(ll).setRadius(pos.accuracy).addTo(map);
      }
      if (first) {
        first = false;
        setStatus(FW.icon("check-circle") + esc(FW.t("live_location_on", { m: Math.round(pos.accuracy) })), "ok");
        setTimeout(() => setStatus(""), 3500);
        if (recenter) map.setView(ll, 17);
      }
    }, (err) => {
      setStatus(FW.icon("alert") + esc(FW.geo.errorText(err.code)), "warn");
    });
  }

  function setDrawing(on, root) {
    drawing = on;
    const $ = (id) => root.querySelector(id);
    $("#dStart").hidden = on;
    ["#dGps", "#dUndo", "#dClear", "#dDone"].forEach((id) => ($(id).hidden = !on));
    root.querySelector(".map-panel").classList.toggle("drawing", on);
    $("#drawHint").textContent = FW.t(on ? "draw_hint_tap" : points.length >= 3 ? "draw_hint_edit" : "draw_hint_start");
    redraw();
  }

  function redraw() {
    if (!map) return;
    if (polygon) map.removeLayer(polygon);
    vertexLayer.clearLayers();
    polygon = null;
    if (points.length >= 2) {
      const ll = points.map((p) => [p.lat, p.lng]);
      polygon = (points.length >= 3 ? L.polygon(ll) : L.polyline(ll)).setStyle({ color: "#ffeb3b", weight: 3, fillColor: "#fdd835", fillOpacity: 0.35 }).addTo(map);
    }
    points.forEach((p, i) => {
      const m = L.marker([p.lat, p.lng], {
        draggable: drawing,
        icon: L.divIcon({ className: "vertex" + (i === 0 ? " first" : ""), html: "<span></span>", iconSize: [22, 22] }),
      }).addTo(vertexLayer);
      m.on("drag", (e) => { points[i] = { lat: e.latlng.lat, lng: e.latlng.lng }; updateArea(); if (polygon) polygon.setLatLngs(points.map((q) => [q.lat, q.lng])); });
      m.on("dragend", redraw);
    });
    updateArea();
  }

  function updateArea() {
    const acres = FW.geo.areaAcres(points);
    const el = document.getElementById("areaVal");
    if (el) el.textContent = FW.fmt.acres(acres);
    if (points.length >= 3) {
      const a = document.getElementById("fArea");
      if (a) { a.value = acres.toFixed(2); draft.area_acres = a.value; }
      if (accApi) accApi.summary("details", detailsSummary());
    }
  }

  function bindSearch(root) {
    const input = root.querySelector("#mSearch"), list = root.querySelector("#mResults");
    let t;
    input.addEventListener("input", () => {
      clearTimeout(t);
      t = setTimeout(async () => {
        const res = await FW.geo.search(input.value);
        list.hidden = !res.length;
        list.innerHTML = res.map((r, i) => '<li><button data-i="' + i + '">' + FW.icon("pin") + "<span><b>" + esc(r.name) + "</b><small>" + esc(r.sub || "") + "</small></span></button></li>").join("");
        list.onclick = (e) => {
          const b = e.target.closest("[data-i]");
          if (!b) return;
          const r = res[+b.dataset.i];
          map.setView([r.lat, r.lng], r.zoom);
          list.hidden = true;
          input.value = r.name;
          input.blur();
        };
      }, 350);
    });
    input.addEventListener("blur", () => setTimeout(() => (list.hidden = true), 200));
  }
})();
