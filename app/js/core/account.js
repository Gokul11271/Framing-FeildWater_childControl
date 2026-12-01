/*
 * Account: register, log in, log out, change PIN.
 *
 * Accounts live on the cloud server (phone number + 4-digit PIN). Without a server the
 * app still works on this phone only; the account is created on the server the first
 * time it is reachable (FW.sync, using the PIN kept until then).
 */
(function () {
  const S = () => FW.store.get();

  function errorText(e) {
    if (e.offline) return FW.t("server_unreachable");
    if (e.status === 401) return FW.t("err_login");
    if (e.status === 429) return e.message;          // "Too many wrong PINs. Try again in N min."
    return e.message;
  }

  function setAuth(res) {
    FW.store.update((s) => { s.auth = { token: res.token, userId: res.user.id }; s.pendingPin = null; }, { local: true });
  }

  /** Rebuild this phone's data from the cloud account (login on a new or reset phone). */
  async function restore(user) {
    const [fields, family, history] = await Promise.all([
      FW.api.get("/fields"), FW.api.get("/family"), FW.api.get("/irrigation/history?limit=100"),
    ]);
    const idMap = {};
    FW.store.update((s) => {
      Object.assign(s.profile, { name: user.name, phone: user.phone, district: user.district || "", village: user.village || "",
        language: user.language, reminder_channel: user.reminder_channel, lat: user.lat, lng: user.lng });
      s.lang = user.language;
      s.fields = fields.map((f) => {
        const id = f.client_id || "srv-" + f.id;
        idMap[f.id] = id;
        return { id, name: f.name, area_acres: f.area_acres, boundary: f.boundary, soil_id: f.soil_id, lat: f.lat, lng: f.lng, pump_lpm: f.pump_lpm,
          crop: f.crop ? Object.assign({ stage_auto: !!f.crop.planting_date }, f.crop) : null };
      });
      s.family = family.map((m) => ({ id: m.client_id || "srv-" + m.id, name: m.name, relation: m.relation, phone: m.phone, channel: m.channel, language: m.language }));
      s.sessions = history.filter((h) => idMap[h.field_id]).map((h) => ({ id: h.client_id || "srv-" + h.id, field_id: idMap[h.field_id], status: h.status,
        started_at: h.started_at, planned_end: h.planned_end, ended_at: h.ended_at, planned_minutes: h.planned_minutes,
        estimated_litres: h.estimated_litres, completed_via: h.completed_via, alerted: h.status !== "running" }));
      s.activeFieldId = s.fields[0] ? s.fields[0].id : null;
      s.onboarded = s.fields.some((f) => f.crop);
    }, { local: true });
    // Re-arm reminders for a run that is still going
    S().sessions.filter((x) => x.status === "running").forEach((x) =>
      FW.reminders.schedule(x, FW.t("notif_motor_off_title"), FW.t("notif_motor_off_body", { field: (FW.store.field(x.field_id) || {}).name || "" })));
  }

  async function login(phone, pin) {
    const res = await FW.api.post("/auth/login", { phone, pin });
    setAuth(res);
    await restore(res.user);
    FW.store.log("registered", FW.t("act_login", { name: res.user.name }));
    return res.user;
  }

  /**
   * Create the cloud account now if the server is reachable.
   * Returns "created" | "exists" (number already registered) | "deferred" (offline - created later by sync).
   */
  async function register(profile, pin) {
    if (!FW.api.base() || !navigator.onLine) return "deferred";
    try {
      const res = await FW.api.post("/auth/register", {
        name: profile.name, phone: profile.phone, pin, district: profile.district || null, village: profile.village || null,
        language: profile.language, reminder_channel: profile.reminder_channel, lat: profile.lat, lng: profile.lng,
      });
      setAuth(res);
      return "created";
    } catch (e) {
      if (e.status === 409) return "exists";
      if (e.offline) return "deferred";
      throw e;
    }
  }

  function clearLocal() {
    const b = window.AndroidBridge;
    if (b && b.clearAccount) try { b.clearAccount(); } catch (e) { /* ignore */ }
    FW.alarm.stop();
    S().sessions.filter((x) => x.status === "running").forEach((x) => FW.reminders.cancel(x));
    FW.store.reset({ keep: ["lang", "settings", "lastPhone", "deviceId"] });
  }

  /** Log out. Saves pending changes to the cloud first; asks before losing anything. */
  async function logout(all) {
    const s = S();
    const linked = !!(s.auth && s.auth.token);
    if (!linked) {
      // Data exists only on this phone: logging out deletes it.
      if (!(await FW.ui.confirm(FW.t("logout_local_q"), FW.t("logout_delete"), true))) return false;
    } else {
      if (s.sync.dirty && !(await FW.sync.now()) &&
          !(await FW.ui.confirm(FW.t("logout_unsynced_q"), FW.t("logout"), true))) return false;
      try {
        await FW.api.post(all ? "/auth/logout-all" : "/auth/logout");
      } catch (e) {
        if (all) { FW.ui.toast(errorText(e), "error"); return false; }   // must reach the server to end other phones' sessions
      }
    }
    clearLocal();
    location.hash = FW.api.base() ? "#/login" : "#/welcome";
    location.reload();
    return true;
  }

  async function changePin(oldPin, newPin) {
    await FW.api.put("/auth/pin", { old_pin: oldPin, new_pin: newPin });
  }

  FW.account = { login, register, logout, changePin, restore, errorText, linked: () => !!(S().auth && S().auth.token) };
})();
