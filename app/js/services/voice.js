/*
 * Speech-to-text for the voice assistant (free, built into the phone).
 * Android app: native SpeechRecognizer through AndroidBridge (Google speech, Tamil + English).
 * Browser:     Web Speech API (Chrome / Edge).
 * FW.voice.listen(lang, onPartial) -> Promise<string>; FW.voice.stop().
 */
(function () {
  const TAGS = { ta: "ta-IN", en: "en-IN", hi: "hi-IN" };
  let pending = null, browserRec = null;

  // Callbacks used by the Android shell (MainActivity -> evaluateJavascript)
  window.FWVoice = {
    partial(text) { if (pending && pending.onPartial) pending.onPartial(text); },
    result(text) { const p = pending; pending = null; if (p) p.resolve(text || ""); },
    error(code) { const p = pending; pending = null; if (p) p.reject(Object.assign(new Error(code), { code })); },
  };

  function supported() {
    return !!((window.AndroidBridge && window.AndroidBridge.startListening) || window.SpeechRecognition || window.webkitSpeechRecognition);
  }

  function listen(lang, onPartial) {
    stop();
    return new Promise((resolve, reject) => {
      const b = window.AndroidBridge;
      if (b && b.startListening) {
        pending = { resolve, reject, onPartial };
        try { b.startListening(TAGS[lang] || "ta-IN"); } catch (e) { pending = null; reject(Object.assign(e, { code: "unavailable" })); }
        return;
      }
      const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SR) return reject(Object.assign(new Error("unsupported"), { code: "unsupported" }));
      const rec = new SR();
      browserRec = rec;
      rec.lang = TAGS[lang] || "ta-IN";
      rec.interimResults = true;
      rec.maxAlternatives = 1;
      let finalText = "", done = false;
      rec.onresult = (e) => {
        let interim = "";
        for (let i = e.resultIndex; i < e.results.length; i++) {
          if (e.results[i].isFinal) finalText += e.results[i][0].transcript;
          else interim += e.results[i][0].transcript;
        }
        if (onPartial) onPartial(finalText + interim);
      };
      rec.onerror = (e) => { if (!done) { done = true; reject(Object.assign(new Error(e.error), { code: e.error === "not-allowed" ? "denied" : e.error })); } };
      rec.onend = () => { browserRec = null; if (!done) { done = true; resolve(finalText.trim()); } };
      try { rec.start(); } catch (e) { done = true; reject(Object.assign(e, { code: "unavailable" })); }
    });
  }

  function stop() {
    const b = window.AndroidBridge;
    if (b && b.stopListening) try { b.stopListening(); } catch (e) { /* ignore */ }
    if (browserRec) try { browserRec.stop(); } catch (e) { /* ignore */ }
  }

  function errorText(code) {
    return FW.t({ denied: "mic_denied", "no-speech": "mic_no_speech", no_match: "mic_no_speech", unsupported: "mic_unsupported",
      unavailable: "mic_unsupported", network: "mic_network" }[code] || "mic_failed");
  }

  FW.voice = { listen, stop, supported, errorText };
})();
