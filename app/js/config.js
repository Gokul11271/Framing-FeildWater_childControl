/*
 * FarmWater 360 app configuration.
 *
 * apiBase: the FastAPI backend, e.g. "https://farmwater360-api.onrender.com/api".
 *   - Leave empty to run fully on-device (offline mode). The farmer can also set
 *     it later in Profile > Cloud server.
 *   - When the app is opened from the backend itself (http://localhost:8000),
 *     the same server is used automatically.
 */
window.FW = window.FW || {};
FW.CONFIG = {
  apiBase: "https://farmwater360-us.onrender.com/api",
  syncIntervalMs: 30000,
  requestTimeoutMs: 8000,
};
