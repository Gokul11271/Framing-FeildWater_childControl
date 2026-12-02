// Copies the shared mobile UI (../app) into this package so the .exe works offline.
const fs = require("fs");
const path = require("path");
const src = path.join(__dirname, "..", "app");
const dst = path.join(__dirname, "app");
fs.rmSync(dst, { recursive: true, force: true });
fs.cpSync(src, dst, { recursive: true });
console.log("copied app/ ->", dst);
