/*
 * Notifications, voice (text-to-speech), alarm sound and reliable reminders.
 * Inside the Android app these go through the native bridge (window.AndroidBridge):
 * real system notifications, an AlarmManager reminder that fires even if the app
 * is closed, and Android text-to-speech (Tamil/Kannada/Malayalam voices).
 */
(function () {
  const bridge = () => window.AndroidBridge || null;
  const LANG_TAGS = { ta: "ta-IN", en: "en-IN", kn: "kn-IN", ml: "ml-IN" };

  function notify(title, body) {
    const b = bridge();
    if (b && b.sendNotification) { try { b.sendNotification(title, body); return; } catch (e) { /* fall through */ } }
    if ("Notification" in window && Notification.permission === "granted") {
      try { new Notification(title, { body, icon: "assets/mascot.png" }); } catch (e) { /* some browsers need a SW */ }
    }
  }

  function askPermission() {
    if (!bridge() && "Notification" in window && Notification.permission === "default") {
      try { Notification.requestPermission(); } catch (e) { /* ignore */ }
    }
  }

  function speak(text, lang) {
    lang = lang || FW.store.get().lang || "en";
    const b = bridge();
    if (b && b.speak) { try { b.speak(text, LANG_TAGS[lang] || "en-IN"); return true; } catch (e) { /* fall through */ } }
    if ("speechSynthesis" in window) {
      const v = speechSynthesis.getVoices().find((x) => x.lang && x.lang.toLowerCase().startsWith(lang));
      if (!v && lang !== "en") return false; // no voice for this language: reading it in English is gibberish
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = LANG_TAGS[lang] || "en-IN";
      if (v) u.voice = v;
      u.rate = 0.95;
      speechSynthesis.speak(u);
      return true;
    }
    return false;
  }

  function stopSpeaking() {
    const b = bridge();
    if (b && b.stopSpeaking) try { b.stopSpeaking(); } catch (e) { /* ignore */ }
    if ("speechSynthesis" in window) speechSynthesis.cancel();
  }

  // Alarm: repeating two-tone beep + vibration until stopped
  let ctx = null, alarmTimer = null;
  function beep() {
    try {
      ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
      [0, 0.25].forEach((delay, i) => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = "sine"; o.frequency.value = i ? 660 : 880;
        g.gain.setValueAtTime(0.0001, ctx.currentTime + delay);
        g.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + delay + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + delay + 0.22);
        o.connect(g).connect(ctx.destination);
        o.start(ctx.currentTime + delay); o.stop(ctx.currentTime + delay + 0.25);
      });
    } catch (e) { /* audio blocked */ }
    if (navigator.vibrate) navigator.vibrate([300, 150, 300]);
  }
  const alarm = {
    start() {
      if (alarmTimer || !FW.store.get().settings.sound) return;
      beep();
      alarmTimer = setInterval(beep, 1600);
      setTimeout(alarm.stop, 60000);
    },
    stop() { clearInterval(alarmTimer); alarmTimer = null; if (navigator.vibrate) navigator.vibrate(0); },
  };

  const reminders = {
    schedule(session, title, body) {
      const b = bridge();
      if (b && b.scheduleReminder) try { b.scheduleReminder(session.id, new Date(session.planned_end).getTime(), title, body); } catch (e) { /* ignore */ }
    },
    cancel(session) {
      const b = bridge();
      if (b && b.cancelReminder) try { b.cancelReminder(session.id); } catch (e) { /* ignore */ }
    },
  };

  if ("speechSynthesis" in window) { speechSynthesis.getVoices(); speechSynthesis.onvoiceschanged = () => speechSynthesis.getVoices(); }
  FW.notify = notify;
  FW.notify.askPermission = askPermission;
  FW.speak = speak;
  FW.stopSpeaking = stopSpeaking;
  FW.alarm = alarm;
  FW.reminders = reminders;
})();
