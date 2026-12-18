// Writes app/config.js from the CAMERA_KIT_API_TOKEN environment variable at build time,
// so the app can be hosted as static files (Cloudflare Workers static assets or Pages).
// When the variable isn't set, no file is written and server.js serves /config.js instead.
const fs = require("fs");
const path = require("path");

const token = process.env.CAMERA_KIT_API_TOKEN;
const target = path.join(__dirname, "..", "app", "config.js");

if (!token) {
  // Fail on Cloudflare builds (Pages or Workers Builds), where nothing else would serve /config.js.
  if (process.env.CF_PAGES || process.env.WORKERS_CI) {
    console.error("CAMERA_KIT_API_TOKEN is not set. In Cloudflare, add it under Settings > Build > Build variables and secrets, then redeploy.");
    process.exit(1);
  }
  if (fs.existsSync(target)) fs.unlinkSync(target);
  console.log("CAMERA_KIT_API_TOKEN not set: skipping app/config.js (server.js will serve it).");
  process.exit(0);
}

fs.writeFileSync(
  target,
  `window.__APP_CONFIG__ = ${JSON.stringify({ CAMERA_KIT_API_TOKEN: token })};\n`
);
console.log("Wrote app/config.js");
