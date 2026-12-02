/* Step 1 - Welcome: full-screen field scene, app name, language switch, Get Started. */
(function () {
  const esc = (v) => FW.esc(v);

  /** Golden crop field drawn in SVG (no photos needed, works offline). Stalks sway gently. */
  function fieldScene() {
    let seed = 7;
    const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
    const stalk = (x, base, h, scale, dark) => {
      const lean = (rnd() - 0.5) * 30;
      const tipX = x + lean, tipY = base - h;
      let ear = "";
      for (let k = 0; k < 7; k++) {
        const t = k / 7, ey = tipY + t * h * 0.28, ex = tipX - lean * t * 0.25;
        ear += '<ellipse cx="' + (ex - 5 * scale) + '" cy="' + ey + '" rx="' + 4 * scale + '" ry="' + 9 * scale + '" transform="rotate(-25 ' + (ex - 5 * scale) + " " + ey + ')"/>' +
               '<ellipse cx="' + (ex + 5 * scale) + '" cy="' + ey + '" rx="' + 4 * scale + '" ry="' + 9 * scale + '" transform="rotate(25 ' + (ex + 5 * scale) + " " + ey + ')"/>';
      }
      return '<g class="stalk" style="--d:' + (rnd() * -4).toFixed(2) + 's;transform-origin:' + x + "px " + base + 'px">' +
        '<path d="M' + x + " " + base + " Q" + (x + lean * 0.3) + " " + (base - h * 0.6) + " " + tipX + " " + tipY + '" stroke="' + (dark ? "#9a6b12" : "#c9902a") + '" stroke-width="' + 2.4 * scale + '" fill="none"/>' +
        '<g fill="' + (dark ? "#d9a031" : "#f2c453") + '">' + ear + "</g></g>";
    };
    let back = "", front = "";
    for (let i = 0; i < 70; i++) back += stalk(rnd() * 420 - 10, 560 + rnd() * 40, 120 + rnd() * 60, 0.7, false);
    for (let i = 0; i < 34; i++) front += stalk(rnd() * 420 - 10, 860, 230 + rnd() * 150, 1.25, true);
    return '<svg class="w-scene" viewBox="0 0 400 860" preserveAspectRatio="xMidYMax slice" aria-hidden="true">' +
      '<defs><linearGradient id="wSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fdf3dc"/><stop offset=".55" stop-color="#f8d98f"/><stop offset="1" stop-color="#e9a948"/></linearGradient>' +
      '<radialGradient id="wSun" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff7d6"/><stop offset=".45" stop-color="#ffe08a" stop-opacity=".9"/><stop offset="1" stop-color="#ffd36b" stop-opacity="0"/></radialGradient>' +
      '<linearGradient id="wField" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e3b14e"/><stop offset="1" stop-color="#a8721c"/></linearGradient></defs>' +
      '<rect width="400" height="860" fill="url(#wSky)"/>' +
      '<circle class="w-sun" cx="300" cy="430" r="150" fill="url(#wSun)"/>' +
      '<path d="M0 500 Q120 470 220 492 T400 486 V860 H0Z" fill="#b9c46a" opacity=".55"/>' +
      '<path d="M0 540 Q140 515 260 535 T400 528 V860 H0Z" fill="url(#wField)"/>' +
      '<g class="w-back">' + back + "</g><g class=\"w-front\">" + front + "</g></svg>";
  }

  FW.screens = FW.screens || {};
  FW.screens.welcome = {
    id: "welcome",
    bare: true,
    titleKey: "step_welcome",
    render() {
      const s = FW.store.get();
      const cur = s.lang || "ta";
      return {
        body:
          '<div class="w2">' + fieldScene() + '<div class="w2-shade"></div>' +
          '<header class="w2-top">' +
          '<div class="w2-brand"><img src="assets/logo.png" alt="' + esc(FW.t("app_name")) + '"></div>' +
          '<div class="w2-lang" role="radiogroup" aria-label="' + esc(FW.t("choose_language")) + '">' +
          [["ta", "தமிழ்"], ["en", "EN"], ["hi", "हि"]].map(([id, label]) =>
            '<button type="button" role="radio" aria-checked="' + (id === cur) + '" class="' + (id === cur ? "on" : "") + '" data-lang="' + id + '">' + label + "</button>").join("") +
          "</div></header>" +
          '<div class="w2-copy"><h1>' + esc(FW.t("welcome_title")) + "</h1><p>" + esc(FW.t("tagline")) + "</p></div>" +
          '<span class="w2-chip c1">' + FW.icon("droplet") + esc(FW.t("chip_water")) + "</span>" +
          '<span class="w2-chip c2">' + FW.icon("cloud-sun") + esc(FW.t("chip_weather")) + "</span>" +
          '<div class="w2-bottom">' +
          '<button class="w2-start" id="getStarted"><span>' + esc(FW.t("get_started")) + "</span>" + FW.icon("arrow-right") + "</button>" +
          (s.onboarded ? "" : '<a class="w2-login" href="#/login" id="toLogin">' + esc(FW.t("already_registered")) + " <b>" + esc(FW.t("login")) + "</b></a>") +
          "</div></div>",
      };
    },
    mount(root) {
      const setLang = (lang) => FW.store.update((st) => { st.lang = lang; st.profile.language = lang; }, { local: true });
      root.querySelector(".w2-lang").addEventListener("click", (e) => {
        const b = e.target.closest("[data-lang]");
        if (!b) return;
        setLang(b.dataset.lang);
        FW.router.render();
      });
      const toLogin = root.querySelector("#toLogin");
      if (toLogin) toLogin.addEventListener("click", () => { if (!FW.store.get().lang) setLang("ta"); });
      root.querySelector("#getStarted").addEventListener("click", () => {
        const st = FW.store.get();
        if (!st.lang) setLang("ta");
        FW.router.go(st.onboarded ? "home" : "register");
      });
    },
  };
})();
