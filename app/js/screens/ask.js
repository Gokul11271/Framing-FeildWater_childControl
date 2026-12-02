/* Ask tab: voice assistant. Speak (or type) a farming question; the answer is shown and read aloud. */
(function () {
  const esc = FW.esc;
  let busy = false, listening = false;

  /** Snapshot of the farmer's field so answers are about *their* farm. */
  function context() {
    const s = FW.store.get();
    const f = FW.store.field();
    const ctx = { district: [s.profile.village, s.profile.district].filter(Boolean).join(", ") };
    if (!f) return ctx;
    ctx.field = f.name;
    ctx.area_acres = f.area_acres;
    ctx.soil = FW.fmt.name(FW.engine.soil(f.soil_id));
    if (f.crop) {
      const crop = FW.engine.crop(f.crop.crop_id);
      ctx.crop = crop.name.en + " / " + crop.name.ta;
      try { ctx.stage = FW.engine.stage(f.crop.crop_id, FW.irrigation.currentStage(f)).name.en; } catch (e) { /* ignore */ }
      ctx.method = FW.engine.method(f.crop.method_id).name.en;
    }
    const out = s.lastRec[f.id];
    if (out) {
      const r = out.rec;
      ctx.plan = r.decision + ", " + r.water_litres + " litres, " + r.duration_minutes + " min motor, every " + r.interval_days + " days";
      const w = out.weather && out.weather.data;
      if (w) {
        const cur = w.current || {};
        ctx.weather = Math.round(cur.temperature_c) + "°C, humidity " + cur.humidity_pct + "%";
        ctx.rain_forecast = FW.weather.upcoming(w).slice(0, 2).map((d) => d.rain_mm + " mm (" + d.rain_prob + "%)").join(", ");
      }
    }
    const run = FW.store.runningSession(f.id);
    ctx.irrigation = run ? "running, ends " + FW.fmt.time(run.planned_end) : "not running";
    return ctx;
  }

  // ---- read aloud: audio made on the server (Gemini TTS), so it works without a Tamil voice on the phone
  let player = null;
  const audioCache = {};

  function stopAudio() {
    if (player) { player.pause(); player = null; }
    FW.stopSpeaking();
    document.querySelectorAll(".chat-say.playing").forEach((b) => b.classList.remove("playing"));
  }

  async function serverAudio(text, lang) {
    const key = lang + "|" + text;
    if (audioCache[key]) return audioCache[key];
    const s = FW.store.get();
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 45000);
    try {
      const r = await fetch(FW.api.base() + "/assistant/speak", {
        method: "POST", signal: ctrl.signal,
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + s.auth.token, "X-Device-Id": FW.api.deviceId() },
        body: JSON.stringify({ text, language: lang }),
      });
      if (!r.ok) throw new Error("HTTP " + r.status);
      return (audioCache[key] = URL.createObjectURL(await r.blob()));
    } finally { clearTimeout(t); }
  }

  /** Play an answer: server audio first, the phone's own voice as a fallback. */
  async function readAloud(text, lang, btn) {
    stopAudio();
    if (btn) btn.classList.add("loading");
    try {
      if (!FW.account.linked() || !navigator.onLine) throw new Error("offline");
      const url = await serverAudio(text, lang);
      player = new Audio(url);
      if (btn) { btn.classList.add("playing"); player.onended = () => btn.classList.remove("playing"); }
      await player.play();
    } catch (e) {
      if (!FW.speak(text, lang)) FW.ui.toast(FW.t("tts_unavailable"), "error");
    } finally {
      if (btn) btn.classList.remove("loading");
    }
  }

  function bubble(m) {
    return '<div class="chat-q">' + esc(m.question) + "</div>" +
      '<div class="chat-a ' + (m.status && m.status !== "ok" ? "warn" : "") + '"><p>' + esc(m.answer) +
      (m.error ? '<small class="chat-err">' + esc(m.error) + "</small>" : "") + "</p>" +
      '<button class="icon-btn chat-say" data-say="' + esc(m.answer) + '" data-lang="' + esc(m.language || FW.store.get().lang) + '" aria-label="' + esc(FW.t("listen_again")) + '">' + FW.icon("volume") + "</button></div>";
  }

  function paintChat(root) {
    const list = root.querySelector("#chat");
    const items = FW.store.get().assistantChat || [];
    list.innerHTML = items.length ? items.map(bubble).join("")
      : '<div class="chat-empty">' + FW.icon("sparkle") + "<p>" + esc(FW.t("ask_examples")) + "</p></div>";
    list.querySelectorAll("[data-say]").forEach((b) => b.addEventListener("click", () => {
      if (b.classList.contains("playing")) return stopAudio();
      readAloud(b.dataset.say, b.dataset.lang, b);
    }));
    const body = root.querySelector(".screen-body");
    if (body) body.scrollTop = body.scrollHeight;
  }

  async function ask(root, question) {
    question = (question || "").trim();
    if (!question || busy) return;
    if (!FW.account.linked()) return FW.ui.toast(FW.t("ask_login"), "error");
    if (!navigator.onLine) return FW.ui.toast(FW.t("ask_offline"), "error");
    busy = true;
    const lang = FW.store.get().lang || "ta";
    FW.store.update((s) => { s.assistantChat = (s.assistantChat || []).concat([{ question, answer: FW.t("thinking"), status: "pending", language: lang }]).slice(-30); }, { local: true });
    paintChat(root);
    setState(root, "thinking");
    let res;
    try {
      res = await FW.api.post("/assistant/ask", { question, language: lang, context: context() }, { timeout: 40000 });
    } catch (e) {
      res = { answer: e.offline ? FW.t("ask_offline") : FW.t("ask_failed"), status: "error" };
    }
    FW.store.update((s) => {
      const last = s.assistantChat[s.assistantChat.length - 1];
      Object.assign(last, { answer: res.answer, status: res.status, language: lang, error: res.error || null });
    }, { local: true });
    busy = false;
    if (!root.isConnected) return;
    paintChat(root);
    setState(root, "idle");
    if (FW.store.get().settings.sound !== false && res.status === "ok") {
      const btns = root.querySelectorAll(".chat-say");
      readAloud(res.answer, lang, btns[btns.length - 1]);
    }
  }

  function setState(root, state) {
    const mic = root.querySelector("#micBtn");
    if (!mic) return;
    mic.className = "mic-btn " + state;
    root.querySelector("#micLabel").textContent = FW.t({ idle: "tap_to_speak", listening: "listening", thinking: "thinking" }[state]);
  }

  FW.screens.ask = {
    id: "ask",
    titleKey: "ask_title",
    render() {
      return {
        wide: false,
        body: '<div class="chat" id="chat"></div>',
        footer:
          '<div class="ask-bar">' +
          '<div class="ask-live" id="askLive" hidden></div>' +
          '<button class="mic-btn idle" id="micBtn" aria-label="' + esc(FW.t("tap_to_speak")) + '">' + FW.icon("mic") + "<span class=\"mic-ring\"></span></button>" +
          '<p class="mic-label" id="micLabel">' + esc(FW.t("tap_to_speak")) + "</p>" +
          '<form class="ask-type" id="askForm"><input id="askInput" class="input" maxlength="500" placeholder="' + esc(FW.t("type_question")) + '" autocomplete="off">' +
          '<button class="icon-btn" type="submit" aria-label="' + esc(FW.t("send")) + '">' + FW.icon("arrow-right") + "</button></form></div>",
      };
    },
    mount(root) {
      paintChat(root);
      const live = root.querySelector("#askLive");
      root.querySelector("#micBtn").addEventListener("click", async () => {
        if (busy) return;
        if (listening) { FW.voice.stop(); return; }
        if (!FW.voice.supported()) return FW.ui.toast(FW.t("mic_unsupported"), "error");
        stopAudio();
        listening = true;
        setState(root, "listening");
        live.hidden = false; live.textContent = "…";
        try {
          const text = await FW.voice.listen(FW.store.get().lang || "ta", (partial) => { live.textContent = partial; });
          listening = false;
          live.hidden = true;
          if (text) ask(root, text); else { setState(root, "idle"); FW.ui.toast(FW.t("mic_no_speech")); }
        } catch (e) {
          listening = false;
          live.hidden = true;
          setState(root, "idle");
          FW.ui.toast(FW.voice.errorText(e.code), "error");
        }
      });
      root.querySelector("#askForm").addEventListener("submit", (e) => {
        e.preventDefault();
        const input = root.querySelector("#askInput");
        const q = input.value;
        input.value = "";
        ask(root, q);
      });
    },
    unmount() { FW.voice.stop(); stopAudio(); listening = false; },
  };
})();
