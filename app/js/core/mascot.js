/*
 * Animated mascot (the FarmWater cow).
 * Idle: gentle bob + sway, shadow breathing, floating sparkles and water drops.
 * Tap: waves (wiggle) and says the next tip (and reads it aloud when voice is available).
 * FW.mascot.cheer() / .alert() play short reactions from anywhere in the app.
 */
(function () {
  let tipIndex = 0;

  function html(opts) {
    opts = opts || {};
    const tips = opts.tips || [];
    const text = opts.say || tips[0] || "";
    return '<div class="mascot mascot-' + (opts.size || "md") + " " + (opts.cls || "") + '" data-mascot data-tips="' + FW.esc(JSON.stringify(tips)) + '">' +
      (text ? '<div class="mascot-bubble" aria-live="polite">' + FW.esc(text) + "</div>" : "") +
      '<div class="mascot-stage">' +
      '<span class="mascot-fx fx1">' + FW.icon("sparkle") + "</span>" +
      '<span class="mascot-fx fx2">' + FW.icon("droplet") + "</span>" +
      '<span class="mascot-fx fx3">' + FW.icon("sparkle") + "</span>" +
      '<button class="mascot-btn" type="button" aria-label="' + FW.esc(FW.t("mascot_tap")) + '">' +
      '<img class="mascot-img" src="assets/mascot.png" alt="" draggable="false"></button>' +
      '<div class="mascot-shadow"></div></div></div>';
  }

  function play(el, cls, ms) {
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
    setTimeout(() => el.classList.remove(cls), ms || 1000);
  }

  function bind(root) {
    FW.ui.$$(root, "[data-mascot]").forEach((m) => {
      const btn = m.querySelector(".mascot-btn");
      const bubble = m.querySelector(".mascot-bubble");
      let tips = [];
      try { tips = JSON.parse(m.dataset.tips || "[]"); } catch (e) { tips = []; }
      btn.addEventListener("click", () => {
        play(m, "is-wave", 900);
        if (bubble && tips.length > 1) {
          tipIndex = (tipIndex + 1) % tips.length;
          bubble.textContent = tips[tipIndex];
          play(bubble, "pop", 400);
        }
        if (bubble && FW.store.get().settings.sound) FW.speak(bubble.textContent);
      });
    });
  }

  function react(cls, say) {
    document.querySelectorAll("[data-mascot]").forEach((m) => {
      play(m, cls, 1400);
      const bubble = m.querySelector(".mascot-bubble");
      if (bubble && say) { bubble.textContent = say; play(bubble, "pop", 400); }
    });
  }

  FW.mascot = { html, bind, cheer: (say) => react("is-cheer", say), alert: (say) => react("is-alert", say) };
})();
