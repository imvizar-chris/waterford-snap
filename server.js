const path = require("path");
const express = require("express");

const app = express();

const PORT = Number.parseInt(process.env.PORT ?? "8000", 10);
const HOST = "0.0.0.0";

const staticDir = path.join(__dirname, "app");

app.disable("x-powered-by");
app.use(express.static(staticDir));

app.get("/config.js", (_req, res) => {
  const token = process.env.CAMERA_KIT_API_TOKEN ?? "";
  res.type("application/javascript");
  res.set("Cache-Control", "no-store");
  res.status(200).send(
    `window.__APP_CONFIG__ = ${JSON.stringify({
      CAMERA_KIT_API_TOKEN: token,
    })};\n`
  );
});

app.get("/health", (_req, res) => {
  res.status(200).send("ok");
});

app.get("*", (_req, res) => {
  res.sendFile(path.join(staticDir, "index.html"));
});

app.listen(PORT, HOST, () => {
  // eslint-disable-next-line no-console
  console.log(`Listening on http://${HOST}:${PORT}`);
});

