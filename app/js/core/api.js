/*
 * Cloud API client + offline sync.
 * Every call has a timeout and fails soft: the app keeps working on-device.
 */
(function () {
  /**
   * Server to use: (1) address set in Profile, (2) the server this page came from (browser, Render,
   * localhost), (3) FW.CONFIG.apiBase - used by the packaged Android APK and Windows .exe.
   */
  function base() {
    const own = FW.store.get().settings.apiBase;
    if (own) return own.replace(/\/+$/, "");
    const loc = window.location;
    if (/^https?:$/.test(loc.protocol) && loc.hostname !== "appassets.androidplatform.net") return loc.origin + "/api";
    return (FW.CONFIG.apiBase || "").replace(/\/+$/, "");
  }

  /** Stable id for this phone/browser (so it isn't notified about its own actions). */
  function deviceId() {
    let id = FW.store.get().deviceId;
    if (!id) { id = FW.store.uid("dev"); FW.store.update((s) => { s.deviceId = id; }, { local: true }); }
    return id;
  }

  async function request(method, path, body, opts) {
    const b = base();
    if (!b) throw Object.assign(new Error("offline-mode"), { offline: true });
    if (!navigator.onLine) throw Object.assign(new Error("no-network"), { offline: true });
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), (opts && opts.timeout) || FW.CONFIG.requestTimeoutMs);
    const headers = { "Content-Type": "application/json" };
    const auth = FW.store.get().auth;
    if (auth && auth.token) headers.Authorization = "Bearer " + auth.token;
    headers["X-Device-Id"] = deviceId();
    try {
      const res = await fetch(b + path, { method, headers, body: body ? JSON.stringify(body) : undefined, signal: ctrl.signal });
      const data = res.status === 204 ? null : await res.json().catch(() => null);
      if (!res.ok) throw Object.assign(new Error((data && data.detail) || "HTTP " + res.status), { status: res.status, data });
      return data;
    } catch (e) {
      if (e.name === "AbortError") throw Object.assign(new Error("timeout"), { offline: true });
      if (e instanceof TypeError) throw Object.assign(new Error("unreachable"), { offline: true });
      throw e;
    } finally {
      clearTimeout(timer);
    }
  }

  const api = {
    base,
    get: (p, o) => request("GET", p, null, o),
    post: (p, b, o) => request("POST", p, b, o),
    put: (p, b, o) => request("PUT", p, b, o),
    del: (p, o) => request("DELETE", p, null, o),
    health: () => request("GET", "/health", null, { timeout: 5000 }),
  };

  // ------------------------------------------------------------------ sync
  let timer = null, running = false;

  async function ensureAccount() {
    const s = FW.store.get();
    if (s.auth && s.auth.token) return true;
    if (!s.pendingPin || !s.profile.phone) return false;
    const p = s.profile;
    let res;
    try {
      res = await api.post("/auth/register", {
        name: p.name, phone: p.phone, pin: s.pendingPin, district: p.district || null, village: p.village || null,
        language: p.language, reminder_channel: p.reminder_channel, lat: p.lat, lng: p.lng,
      });
    } catch (e) {
      if (e.status !== 409) throw e;
      res = await api.post("/auth/login", { phone: p.phone, pin: s.pendingPin });
    }
    FW.store.update((st) => { st.auth = { token: res.token, userId: res.user.id }; st.pendingPin = null; }, { local: true });
    return true;
  }

  function snapshot() {
    const s = FW.store.get();
    const p = s.profile;
    return {
      profile: { name: p.name, district: p.district || null, village: p.village || null, language: p.language,
        reminder_channel: p.reminder_channel, lat: p.lat, lng: p.lng },
      fields: s.fields.map((f) => ({
        client_id: f.id, name: f.name, area_acres: f.area_acres, boundary: f.boundary || null, soil_id: f.soil_id,
        lat: f.lat, lng: f.lng, pump_lpm: f.pump_lpm || null,
        crop: f.crop ? { crop_id: f.crop.crop_id, variety: f.crop.variety || null, planting_date: f.crop.planting_date || null,
          stage_id: f.crop.stage_id, method_id: f.crop.method_id } : null,
      })),
      family: s.family.map((m) => ({ client_id: m.id, name: m.name, relation: m.relation || null, phone: m.phone,
        channel: m.channel, language: m.language })),
      sessions: s.sessions.slice(0, 100).map((x) => ({
        client_id: x.id, field_client_id: x.field_id, status: x.status, started_at: x.started_at,
        planned_end: x.planned_end, ended_at: x.ended_at || null, planned_minutes: x.planned_minutes,
        estimated_litres: x.estimated_litres || null, completed_via: x.completed_via || null,
      })),
    };
  }

  /** Server is authoritative for IVR outcomes (completed / extended by keypress). */
  function merge(res) {
    FW.store.update((s) => {
      for (const srv of res.sessions || []) {
        const local = s.sessions.find((x) => x.id === srv.client_id);
        if (!local || local.status !== "running") continue;
        if (srv.status === "completed") {
          local.status = "completed"; local.ended_at = srv.ended_at; local.completed_via = srv.completed_via;
          FW.events && FW.events.emit("session-completed-remotely", local);
        } else if (srv.planned_end && srv.planned_end > local.planned_end) {
          local.planned_end = srv.planned_end; local.planned_minutes = srv.planned_minutes;
          FW.events && FW.events.emit("session-extended", local);
        }
      }
      s.sync = { dirty: false, lastSyncAt: res.synced_at || new Date().toISOString(), lastError: null };
    }, { local: true });
  }

  async function syncNow() {
    if (running || !base()) return false;
    running = true;
    try {
      if (!(await ensureAccount())) return false;
      merge(await api.post("/sync", snapshot()));
      try { FW.api.info = await api.health(); } catch (e) { /* keep last known */ }
      await pollNotifications();
      return true;
    } catch (e) {
      if (e.status === 401) {
        FW.store.update((s) => { s.auth = null; }, { local: true });
        FW.ui && FW.ui.toast(FW.t("session_expired"), "error");
      }
      FW.store.update((s) => { s.sync.lastError = e.message; }, { local: true });
      return false;
    } finally {
      running = false;
      FW.events && FW.events.emit("sync");
    }
  }

  /**
   * Show new account notifications (from the server, other phones, IVR) as device notifications.
   * Also gives the Android app what it needs to keep checking in the background.
   */
  async function pollNotifications() {
    const s = FW.store.get();
    if (!(s.auth && s.auth.token)) return;
    if (s.lastNotifId == null) {   // first time: start from now, don't replay old history
      const r = await api.get("/notifications/latest-id");
      FW.store.update((st) => { st.lastNotifId = r.id; }, { local: true });
    } else {
      const fresh = await api.get("/notifications?after=" + s.lastNotifId);
      if (fresh.length) {
        fresh.slice().reverse().forEach((n) => {
          FW.notify(n.title, n.message);
          FW.ui.toast(n.title);
          FW.store.log(n.kind === "motor_off_reminder" ? "reminder" : n.kind === "irrigation_started" ? "started" : "completed", n.title + " - " + n.message);
        });
        FW.store.update((st) => { st.lastNotifId = Math.max(...fresh.map((n) => n.id)); }, { local: true });
      }
    }
    const b = window.AndroidBridge;
    if (b && b.setAccount) try { b.setAccount(base(), s.auth.token, deviceId(), FW.store.get().lastNotifId || 0); } catch (e) { /* older shell */ }
  }

  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(syncNow, 1200);
  }

  function start() {
    window.addEventListener("online", schedule);
    setInterval(() => { if (base()) syncNow(); }, FW.CONFIG.syncIntervalMs);
    schedule();
  }

  /** True when this phone is signed in to a reachable cloud server. */
  api.linked = () => !!(base() && FW.store.get().auth && FW.store.get().auth.token && navigator.onLine);
  /** Server places real phone calls (Twilio configured). */
  api.realIvr = () => !!(api.linked() && api.info && api.info.ivr && api.info.ivr.provider !== "mock" && api.info.ivr.ready);
  api.info = null;
  FW.api = api;
  FW.sync = { now: syncNow, schedule, start, pollNotifications };
  FW.api.deviceId = deviceId;
})();
