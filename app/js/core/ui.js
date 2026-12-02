/* Shared UI helpers: screen frame, stepper, tab bar, sheets, toasts, formatting. */
(function () {
  const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const $ = (root, sel) => root.querySelector(sel);
  const $$ = (root, sel) => Array.from(root.querySelectorAll(sel));

  // ---------------------------------------------------------------- events
  const handlers = {};
  FW.events = {
    on(name, fn) { (handlers[name] = handlers[name] || new Set()).add(fn); return () => handlers[name].delete(fn); },
    emit(name, data) { (handlers[name] || []).forEach((fn) => { try { fn(data); } catch (e) { console.error(e); } }); },
  };

  // ------------------------------------------------------------ formatting
  const locale = () => ({ ta: "ta-IN", hi: "hi-IN" }[FW.store.get().lang] || "en-IN");
  const fmt = {
    num: (n, d) => Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: d == null ? 0 : d }),
    litres(n) {
      if (n >= 1e5) return fmt.num(Math.round(n / 1000) * 1000);
      if (n >= 1000) return fmt.num(Math.round(n / 100) * 100);
      return fmt.num(Math.round(n / 10) * 10);
    },
    duration(min) {
      min = Math.max(0, Math.round(min || 0));
      if (min < 60) return min + " " + FW.t("unit_min");
      const h = Math.floor(min / 60), m = min % 60;
      return h + " " + FW.t("unit_hr") + (m ? " " + m + " " + FW.t("unit_min") : "");
    },
    clock(ms) {
      const s = Math.max(0, Math.ceil(ms / 1000));
      const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
      const pad = (x) => String(x).padStart(2, "0");
      return (h ? h + ":" + pad(m) : pad(m)) + ":" + pad(sec);
    },
    time: (d) => new Date(d).toLocaleTimeString(locale(), { hour: "numeric", minute: "2-digit" }),
    date: (d) => new Date(d).toLocaleDateString(locale(), { day: "numeric", month: "short" }),
    weekday: (d) => new Date(d).toLocaleDateString(locale(), { weekday: "short" }),
    dateTime: (d) => fmt.date(d) + ", " + fmt.time(d),
    ago(d) {
      const s = (Date.now() - new Date(d)) / 1000;
      if (s < 60) return FW.t("just_now");
      if (s < 3600) return FW.t("min_ago", { n: Math.floor(s / 60) });
      if (s < 86400) return FW.t("hr_ago", { n: Math.floor(s / 3600) });
      return fmt.date(d);
    },
    acres: (a) => fmt.num(a, 2),
    name: (obj) => (obj && obj.name ? obj.name[FW.store.get().lang] || obj.name.en : ""),
  };

  // ------------------------------------------------------------------ toast
  let toastTimer;
  function toast(msg, kind) {
    let el = document.getElementById("toast");
    el.className = "toast show " + (kind || "");
    el.innerHTML = FW.icon(kind === "error" ? "alert" : kind === "ok" ? "check-circle" : "info") + "<span>" + esc(msg) + "</span>";
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (el.className = "toast"), 3200);
  }

  // ------------------------------------------------------------------ sheet
  function sheet(html, opts) {
    opts = opts || {};
    const wrap = document.createElement("div");
    wrap.className = "sheet-wrap";
    wrap.innerHTML = '<div class="sheet-scrim"></div><div class="sheet ' + (opts.cls || "") + '" role="dialog" aria-modal="true">' +
      '<div class="sheet-grip"></div>' +
      (opts.title ? '<div class="sheet-head"><h3>' + esc(opts.title) + '</h3><button class="icon-btn" data-close aria-label="' + esc(FW.t("close")) + '">' + FW.icon("x") + "</button></div>" : "") +
      '<div class="sheet-body">' + html + "</div></div>";
    document.body.appendChild(wrap);
    requestAnimationFrame(() => wrap.classList.add("open"));
    const close = () => {
      wrap.classList.remove("open");
      setTimeout(() => wrap.remove(), 250);
      opts.onClose && opts.onClose();
    };
    if (opts.dismissable !== false) wrap.querySelector(".sheet-scrim").addEventListener("click", close);
    $$(wrap, "[data-close]").forEach((b) => b.addEventListener("click", close));
    return { el: wrap.querySelector(".sheet"), close };
  }

  function confirm(msg, okLabel, danger) {
    return new Promise((resolve) => {
      const s = sheet('<p class="confirm-msg">' + esc(msg) + '</p><div class="row gap">' +
        '<button class="btn btn-ghost grow" data-no>' + esc(FW.t("cancel")) + "</button>" +
        '<button class="btn ' + (danger ? "btn-danger" : "btn-primary") + ' grow" data-yes>' + esc(okLabel || FW.t("ok")) + "</button></div>",
        { onClose: () => resolve(false) });
      s.el.querySelector("[data-yes]").addEventListener("click", () => { resolve(true); s.close(); });
      s.el.querySelector("[data-no]").addEventListener("click", () => s.close());
    });
  }

  // ------------------------------------------------------------------ frame
  const STEP_KEYS = ["step_welcome", "step_register", "step_map", "step_crop", "step_water", "step_weather", "step_irrigation", "step_family"];

  function stepper(ctx) {
    if (!ctx.onboarding || ctx.step < 1) return "";
    const pct = ((ctx.step - 1) / (ctx.steps - 1)) * 100;
    return '<div class="stepper" aria-label="' + esc(FW.t("step_x_of_y", { x: ctx.step, y: ctx.steps })) + '">' +
      '<div class="stepper-meta"><span class="stepper-count">' + esc(FW.t("step_x_of_y", { x: ctx.step, y: ctx.steps })) + "</span>" +
      "</div>" +
      '<div class="stepper-track"><div class="stepper-fill" style="width:' + pct + '%"></div>' +
      STEP_KEYS.map((k, i) => '<span class="stepper-dot ' + (i + 1 < ctx.step ? "done" : i + 1 === ctx.step ? "now" : "") + '" title="' + esc(FW.t(k)) + '" style="left:' + (i / (ctx.steps - 1)) * 100 + '%"></span>').join("") +
      "</div>" +
      '<ol class="stepper-labels">' + STEP_KEYS.map((k, i) => '<li class="' + (i + 1 < ctx.step ? "done" : i + 1 === ctx.step ? "now" : "") + '">' + esc(FW.t(k)) + "</li>").join("") + "</ol></div>";
  }

  function syncChip() {
    const s = FW.store.get();
    if (!FW.api.base()) return '<span class="chip chip-muted" title="' + esc(FW.t("sync_device_only")) + '">' + FW.icon("cloud") + '<span class="hide-sm">' + esc(FW.t("sync_device_only")) + "</span></span>";
    if (!navigator.onLine) return '<span class="chip chip-warn">' + FW.icon("wifi-off") + '<span class="hide-sm">' + esc(FW.t("offline")) + "</span></span>";
    if (s.sync.lastError) return '<button class="chip chip-warn" data-sync>' + FW.icon("refresh") + '<span class="hide-sm">' + esc(FW.t("sync_retry")) + "</span></button>";
    return '<button class="chip chip-ok" data-sync>' + FW.icon("cloud-check") + '<span class="hide-sm">' + esc(s.sync.lastSyncAt ? FW.t("synced") : FW.t("sync_pending")) + "</span></button>";
  }

  const TABS = [
    { id: "home", icon: "home", key: "tab_home", route: "home" },
    { id: "fields", icon: "pin", key: "tab_fields", route: "fields" },
    { id: "plan", icon: "droplet", key: "tab_plan", route: "irrigation" },
    { id: "ask", icon: "mic", key: "tab_ask", route: "ask" },
    { id: "schemes", icon: "landmark", key: "tab_schemes", route: "schemes" },
    { id: "family", icon: "users", key: "tab_family", route: "family" },
    { id: "profile", icon: "user", key: "tab_profile", route: "profile" },
  ];

  function tabbar(ctx) {
    if (ctx.onboarding || !ctx.tab) return "";
    return '<nav class="tabbar" aria-label="Main">' + '<div class="tabbar-brand">' + FW.LOGO + "</div>" +
      TABS.map((t) => '<a href="#/' + t.route + '" class="tab ' + (ctx.tab === t.id ? "active" : "") + '"' + (ctx.tab === t.id ? ' aria-current="page"' : "") + ">" +
        FW.icon(t.icon) + "<span>" + esc(FW.t(t.key)) + "</span></a>").join("") + "</nav>";
  }

  function frame(screen, ctx) {
    const out = screen.render(ctx);
    if (screen.bare) return '<section class="screen screen-' + screen.id + ' bare">' + out.body + "</section>";
    const hasTabs = !ctx.onboarding && ctx.tab;
    const back = screen.alwaysBack || (screen.back !== false && (ctx.onboarding ? ctx.step > 1 : screen.id !== "home"));
    return '<section class="screen screen-' + screen.id + (hasTabs ? " has-tabs" : "") + '">' +
      tabbar(ctx) +
      '<div class="screen-main">' +
      '<header class="appbar"><div class="container appbar-row ' + (out.wide ? "wide" : "") + '">' +
      (back ? '<button class="icon-btn" data-back aria-label="' + esc(FW.t("back")) + '">' + FW.icon("arrow-left") + "</button>" : '<span class="appbar-logo">' + FW.LOGO + "</span>") +
      '<div class="appbar-title"><h1>' + esc(FW.t(screen.titleKey)) + "</h1></div>" +
      '<div class="appbar-actions" id="appbarActions">' + (out.actions || "") + syncChip() + "</div></div>" +
      '<div class="container ' + (out.wide ? "wide" : "") + '">' + stepper(ctx) + "</div></header>" +
      '<div class="screen-body"><div class="container ' + (out.wide ? "wide" : "") + '">' + out.body + "</div></div>" +
      (out.footer ? '<footer class="screen-footer"><div class="container">' + out.footer + "</div></footer>" : "") +
      "</div></section>";
  }

  function bindFrame(root, ctx) {
    const back = $(root, "[data-back]");
    if (back) back.addEventListener("click", () => {
      if (ctx.onboarding && ctx.step > 1) FW.router.go(FW.router.FLOW[ctx.step - 2]);
      else if (history.length > 1) history.back();
      else FW.router.go("home");
    });
    $$(root, "[data-sync]").forEach((b) => b.addEventListener("click", async () => {
      b.classList.add("spin");
      const ok = await FW.sync.now();
      toast(ok ? FW.t("synced") : FW.t("sync_failed"), ok ? "ok" : "error");
      refreshChip();
    }));
  }

  function refreshChip() {
    const box = document.getElementById("appbarActions");
    if (!box) return;
    const old = box.querySelector(".chip");
    if (old) {
      const tmp = document.createElement("div");
      tmp.innerHTML = syncChip();
      old.replaceWith(tmp.firstChild);
      bindFrame(box, {});
    }
  }

  // --------------------------------------------------------------- widgets
  function chips(name, options, value, opts) {
    opts = opts || {};
    return '<div class="chips ' + (opts.cls || "") + '" role="radiogroup" data-chips="' + esc(name) + '">' +
      options.map((o) => '<button type="button" role="radio" class="chip-opt ' + (o.value === value ? "on" : "") + '" aria-checked="' + (o.value === value) + '" data-value="' + esc(o.value) + '">' +
        (o.icon || "") + "<span>" + esc(o.label) + "</span>" + (o.sub ? "<small>" + esc(o.sub) + "</small>" : "") + "</button>").join("") + "</div>";
  }

  function bindChips(root, name, onChange) {
    const box = $(root, '[data-chips="' + name + '"]');
    if (!box) return;
    box.addEventListener("click", (e) => {
      const b = e.target.closest(".chip-opt");
      if (!b) return;
      $$(box, ".chip-opt").forEach((x) => { x.classList.toggle("on", x === b); x.setAttribute("aria-checked", x === b); });
      onChange(b.dataset.value);
    });
  }

  function field(label, input, opts) {
    opts = opts || {};
    return '<label class="field ' + (opts.cls || "") + '"><span class="field-label">' + (opts.icon ? FW.icon(opts.icon) : "") + esc(label) +
      (opts.optional ? ' <em>' + esc(FW.t("optional")) + "</em>" : "") + "</span>" + input +
      '<span class="field-err"></span></label>';
  }

  function setError(input, msg) {
    const f = input.closest(".field");
    if (!f) return;
    f.classList.toggle("invalid", !!msg);
    f.querySelector(".field-err").textContent = msg || "";
    if (msg) input.focus();
  }

  /** Collapsible card: shows icon + title + one-line summary; tap to expand the options. */
  function acc(id, icon, title, summary, body, open) {
    return '<section class="acc' + (open ? " open" : "") + '" data-acc="' + esc(id) + '">' +
      '<button type="button" class="acc-head" aria-expanded="' + !!open + '">' +
      '<span class="acc-ic">' + FW.icon(icon) + '</span><span class="acc-text"><b>' + esc(title) + '</b><small class="acc-sum">' + summary + "</small></span>" +
      FW.icon("chevron-down", "acc-chev") + "</button>" +
      '<div class="acc-body"><div class="acc-inner">' + body + "</div></div></section>";
  }

  /** One section open at a time. Returns helpers to close a section or change its summary. */
  function bindAcc(root) {
    const all = () => Array.from(root.querySelectorAll("[data-acc]"));
    const set = (sec, open) => { sec.classList.toggle("open", open); sec.querySelector(".acc-head").setAttribute("aria-expanded", open); };
    all().forEach((sec) => sec.querySelector(".acc-head").addEventListener("click", () => {
      const willOpen = !sec.classList.contains("open");
      all().forEach((x) => set(x, false));
      set(sec, willOpen);
      if (willOpen) setTimeout(() => sec.scrollIntoView({ behavior: "smooth", block: "nearest" }), 260);
    }));
    return {
      close: (id) => { const s = root.querySelector('[data-acc="' + id + '"]'); if (s) set(s, false); },
      summary: (id, html) => { const s = root.querySelector('[data-acc="' + id + '"] .acc-sum'); if (s) s.innerHTML = html; },
    };
  }

  function decisionMeta(decision) {
    return {
      IRRIGATE: { cls: "ok", icon: "droplet", key: "dec_irrigate" },
      REDUCE: { cls: "warn", icon: "droplets", key: "dec_reduce" },
      POSTPONE: { cls: "warn", icon: "cloud-rain", key: "dec_postpone" },
      SKIP: { cls: "info", icon: "cloud-rain", key: "dec_skip" },
    }[decision] || { cls: "info", icon: "info", key: "dec_irrigate" };
  }

  FW.esc = esc;
  FW.fmt = fmt;
  FW.ui = { $, $$, toast, sheet, confirm, frame, bindFrame, refreshChip, chips, bindChips, field, setError, decisionMeta, stepper, acc, bindAcc };
})();
