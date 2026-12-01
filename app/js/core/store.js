/*
 * Local state (offline-first). Everything the farmer enters lives here first,
 * in localStorage, and is pushed to the cloud by FW.sync when online.
 */
(function () {
  const KEY = "fw360:v2";
  const listeners = new Set();

  const defaults = () => ({
    lang: null,
    onboarded: false,
    profile: { name: "", phone: "", district: "", village: "", language: "ta", reminder_channel: "app", lat: null, lng: null },
    auth: null,               // { token, userId }
    pendingPin: null,         // kept only until the cloud account is created
    settings: { apiBase: "", sound: true },
    fields: [],
    activeFieldId: null,
    family: [],
    sessions: [],
    weatherCache: {},
    lastRec: {},
    activity: [],
    ivrCalls: [],
    sync: { dirty: false, lastSyncAt: null, lastError: null },
  });

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return defaults();
      const saved = JSON.parse(raw);
      const d = defaults();
      return Object.assign(d, saved, {
        profile: Object.assign(d.profile, saved.profile),
        settings: Object.assign(d.settings, saved.settings),
        sync: Object.assign(d.sync, saved.sync),
      });
    } catch (e) {
      return defaults();
    }
  }

  let state = load();

  function persist() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* storage full or blocked */ }
  }

  function uid(prefix) {
    const rnd = (crypto && crypto.getRandomValues) ? Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => b.toString(16).padStart(2, "0")).join("") : Math.random().toString(16).slice(2, 14);
    return (prefix || "id") + "-" + Date.now().toString(36) + "-" + rnd;
  }

  /** Mutate state through a function; marks data dirty for sync unless {local:true}. */
  function update(fn, opts) {
    fn(state);
    if (!(opts && opts.local)) state.sync.dirty = true;
    persist();
    listeners.forEach((l) => { try { l(state); } catch (e) { console.error(e); } });
    if (!(opts && opts.local) && FW.sync) FW.sync.schedule();
  }

  function log(kind, text, extra) {
    update((s) => {
      s.activity.unshift(Object.assign({ id: uid("a"), t: new Date().toISOString(), kind, text }, extra || {}));
      s.activity = s.activity.slice(0, 60);
    }, { local: true });
  }

  const get = () => state;
  const field = (id) => state.fields.find((f) => f.id === (id || state.activeFieldId)) || state.fields[0] || null;
  const runningSession = (fieldId) =>
    state.sessions.find((s) => s.status === "running" && (!fieldId || s.field_id === fieldId)) || null;

  /** Wipe this phone's data. opts.keep: top-level keys to keep (e.g. language, server address). */
  function reset(opts) {
    const fresh = defaults();
    ((opts && opts.keep) || []).forEach((k) => { fresh[k] = state[k]; });
    if (opts && opts.keep && opts.keep.includes("lang")) fresh.profile.language = state.lang || fresh.profile.language;
    state = fresh;
    persist();
  }

  FW.store = { get, update, log, uid, field, runningSession, reset, subscribe: (fn) => (listeners.add(fn), () => listeners.delete(fn)) };
})();
