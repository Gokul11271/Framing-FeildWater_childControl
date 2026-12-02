/*
 * Uzhavan Neervalam - Windows app (Electron).
 * Shows the same app as the Android APK. The UI is packaged inside the .exe and talks
 * to the cloud server set in app/js/config.js (Render), so accounts and data are shared
 * with the phone app.
 */
const { app, BrowserWindow, protocol, net, shell, session, Menu } = require("electron");
const path = require("path");
const { pathToFileURL } = require("url");

// Serve the packaged UI from app://local/ - a secure origin, so storage, fetch and the
// microphone behave like on a website (file:// would block some of them).
protocol.registerSchemesAsPrivileged([
  { scheme: "app", privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } },
]);

function createWindow() {
  const win = new BrowserWindow({
    width: 430, height: 900, minWidth: 360, minHeight: 600,
    title: "உழவன் நீர்வளம்",
    icon: path.join(__dirname, "app", "assets", "logo.png"),
    backgroundColor: "#f6f1e3",
    autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  // Links to scheme portals, Twilio, etc. open in the normal browser
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: "deny" }; });
  win.webContents.on("will-navigate", (e, url) => {
    if (!url.startsWith("app://")) { e.preventDefault(); shell.openExternal(url); }
  });
  win.loadURL("app://local/index.html");
}

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  const root = path.join(__dirname, "app");
  protocol.handle("app", (request) => {
    const { pathname } = new URL(request.url);
    const file = path.normalize(path.join(root, decodeURIComponent(pathname)));
    if (!file.startsWith(root)) return new Response("Not found", { status: 404 });
    return net.fetch(pathToFileURL(file).toString());
  });
  // Allow what the app needs: microphone (voice questions), notifications, location
  session.defaultSession.setPermissionRequestHandler((_wc, permission, cb) => {
    cb(["media", "notifications", "geolocation", "clipboard-sanitized-write"].includes(permission));
  });
  createWindow();
  app.on("activate", () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
