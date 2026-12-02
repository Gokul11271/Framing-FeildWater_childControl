/*
 * Hash router. Onboarding flow (in order):
 *   welcome -> register -> field -> crop -> water -> weather -> irrigation -> family
 * After onboarding: home dashboard with tab bar (home, fields, plan, family, profile).
 */
(function () {
  const FLOW = ["welcome", "register", "field", "crop", "water", "weather", "irrigation", "family"];
  const TABS = { login: null, home: "home", fields: "fields", irrigation: "plan", water: "plan", weather: "plan", family: "family", profile: "profile", crop: "fields", field: "fields", ask: "ask", schemes: "schemes" };
  const THEMES = {
    welcome: "harvest", register: "earth", login: "earth", profile: "earth",
    field: "leaf", fields: "leaf", crop: "olive", water: "water", weather: "sky",
    irrigation: "teal", family: "sunset", home: "forest", ask: "violet", schemes: "gold",
  };
  let current = null, currentName = null;

  function parse() {
    const h = (location.hash || "").replace(/^#\/?/, "");
    const [name, query] = h.split("?");
    const params = {};
    (query || "").split("&").filter(Boolean).forEach((kv) => {
      const [k, v] = kv.split("=");
      params[decodeURIComponent(k)] = decodeURIComponent(v || "");
    });
    return { name: name || "", params };
  }

  function go(name, params, replace) {
    const q = params ? "?" + Object.entries(params).map(([k, v]) => encodeURIComponent(k) + "=" + encodeURIComponent(v)).join("&") : "";
    const target = "#/" + name + q;
    if (replace) location.replace(target);
    else if (location.hash === target) render();
    else location.hash = target;
  }

  function guard(name) {
    const s = FW.store.get();
    if (!s.lang && name !== "welcome") return "welcome";
    if (!name) return s.onboarded ? "home" : "welcome";
    if (!s.onboarded) {
      const idx = FLOW.indexOf(name);
      // During onboarding you can't skip ahead of what's been filled in
      if (idx >= 2 && !s.profile.name) return "register";
      if (idx >= 3 && !s.fields.length) return "field";
      if (idx >= 4 && !(FW.store.field() && FW.store.field().crop)) return "crop";
      if (idx < 0 && name !== "profile" && name !== "login") return "welcome";
    }
    return FW.screens[name] ? name : (s.onboarded ? "home" : "welcome");
  }

  function render() {
    const { name, params } = parse();
    const target = guard(name);
    if (target !== name) return go(target, null, true);
    if (current && current.unmount) { try { current.unmount(); } catch (e) { console.error(e); } }
    const screen = FW.screens[target];
    const s = FW.store.get();
    const ctx = {
      params,
      onboarding: !s.onboarded,
      step: FLOW.indexOf(target) + 1,
      steps: FLOW.length,
      tab: TABS[target] || null,
    };
    document.body.dataset.theme = "farm"; // one calm theme everywhere (was per-section colours)
    const view = document.getElementById("view");
    const forward = currentName == null || FLOW.indexOf(target) >= FLOW.indexOf(currentName);
    view.className = "view " + (forward ? "enter-fwd" : "enter-back");
    view.innerHTML = FW.ui.frame(screen, ctx);
    void view.offsetWidth; // restart animation
    view.classList.add("in");
    FW.ui.bindFrame(view, ctx);
    current = screen; currentName = target;
    if (screen.mount) screen.mount(view, ctx);
    document.title = FW.t("app_name") + " - " + FW.t(screen.titleKey || "app_name");
    const scroller = view.querySelector(".screen-body");
    if (scroller) scroller.scrollTop = 0;
  }

  function next(from) {
    const i = FLOW.indexOf(from);
    return i >= 0 && i < FLOW.length - 1 ? FLOW[i + 1] : "home";
  }

  FW.router = { go, render, next, FLOW, current: () => currentName, start: () => { window.addEventListener("hashchange", render); render(); } };
})();
