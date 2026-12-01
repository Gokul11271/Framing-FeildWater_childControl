/* Step 1 - Welcome: logo, animated mascot, short intro, language selection, Get Started. */
(function () {
  const LANGS = [
    { id: "ta", glyph: "அ", name: "தமிழ்", en: "Tamil" },
    { id: "en", glyph: "A", name: "English", en: "English" },
    { id: "kn", glyph: "ಕ", name: "ಕನ್ನಡ", en: "Kannada" },
    { id: "ml", glyph: "മ", name: "മലയാളം", en: "Malayalam" },
  ];
  const FLOW_ICONS = ["sparkle", "user", "pin", "sprout", "droplet", "cloud-sun", "timer", "users"];
  const STEP_KEYS = ["step_welcome", "step_register", "step_map", "step_crop", "step_water", "step_weather", "step_irrigation", "step_family"];

  FW.screens = FW.screens || {};
  FW.screens.welcome = {
    id: "welcome",
    bare: true,
    titleKey: "step_welcome",
    render() {
      const cur = FW.store.get().lang || "ta";
      return {
        body:
          '<div class="welcome">' +
          '<div class="welcome-hero">' +
          '<div class="sky"><span class="cloud c1"></span><span class="cloud c2"></span><span class="cloud c3"></span><span class="sun-glow"></span></div>' +
          '<svg class="hills" viewBox="0 0 400 120" preserveAspectRatio="none" aria-hidden="true"><path d="M0 70 Q80 20 160 60 T320 50 T400 60 V120 H0Z" fill="#a5d6a7"/><path d="M0 90 Q100 50 200 85 T400 80 V120 H0Z" fill="#66bb6a"/></svg>' +
          '<div class="brand">' + FW.LOGO + '<div><div class="brand-name">FarmWater <span class="badge-360">360</span></div><p class="brand-tag">' + FW.esc(FW.t("tagline")) + "</p></div></div>" +
          FW.mascot.html({ size: "xl", say: FW.t("mascot_welcome"), tips: [FW.t("mascot_welcome"), FW.t("tip_language"), FW.t("tip_save_water")] }) +
          "</div>" +
          '<div class="welcome-card">' +
          "<h1>" + FW.esc(FW.t("welcome_title")) + "</h1>" +
          '<p class="lead">' + FW.esc(FW.t("welcome_text")) + "</p>" +
          '<h2 class="section-title">' + FW.icon("language") + FW.esc(FW.t("choose_language")) + "</h2>" +
          '<div class="lang-grid" role="radiogroup">' +
          LANGS.map((l) => '<button type="button" role="radio" aria-checked="' + (l.id === cur) + '" class="lang-card ' + (l.id === cur ? "on" : "") + '" data-lang="' + l.id + '">' +
            '<span class="lang-glyph">' + l.glyph + "</span><span class=\"lang-name\">" + l.name + '</span><span class="lang-en">' + l.en + "</span>" +
            '<span class="lang-check">' + FW.icon("check") + "</span></button>").join("") +
          "</div>" +
          '<button class="btn btn-primary btn-lg block" id="getStarted">' + FW.esc(FW.t("get_started")) + FW.icon("arrow-right") + "</button>" +
          (FW.store.get().onboarded ? "" : '<p class="center muted">' + FW.esc(FW.t("already_registered")) + ' <a class="link" href="#/login" id="toLogin">' + FW.esc(FW.t("login")) + "</a></p>") +
          '<ol class="flow-preview" aria-label="' + FW.esc(FW.t("how_it_works")) + '">' +
          STEP_KEYS.map((k, i) => '<li style="--d:' + i * 70 + 'ms"><span class="fp-ic">' + FW.icon(FLOW_ICONS[i]) + "</span><span>" + FW.esc(FW.t(k)) + "</span></li>").join("") +
          "</ol></div></div>",
      };
    },
    mount(root) {
      FW.mascot.bind(root);
      root.querySelector(".lang-grid").addEventListener("click", (e) => {
        const b = e.target.closest("[data-lang]");
        if (!b) return;
        FW.store.update((s) => { s.lang = b.dataset.lang; s.profile.language = b.dataset.lang; }, { local: true });
        FW.router.render();
      });
      const toLogin = root.querySelector("#toLogin");
      if (toLogin) toLogin.addEventListener("click", () => {
        if (!FW.store.get().lang) FW.store.update((st) => { st.lang = "ta"; st.profile.language = "ta"; }, { local: true });
      });
      root.querySelector("#getStarted").addEventListener("click", () => {
        const s = FW.store.get();
        if (!s.lang) FW.store.update((st) => { st.lang = "ta"; st.profile.language = "ta"; }, { local: true });
        FW.router.go(s.onboarded ? "home" : "register");
      });
    },
  };
})();
