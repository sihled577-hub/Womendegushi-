/**
 * Local development server.
 *
 * The production app is a static site plus Vercel functions in /api. This
 * mounts those same handlers on Express so you can run everything with
 * `npm run dev` (with a .env file) without the Vercel CLI.
 */
import "dotenv/config";
import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";

import createVideo from "../api/create-video.js";
import videoStatus from "../api/video-status.js";
import download from "../api/download.js";
import paywallConfig from "../api/paywall-config.js";
import account from "../api/account.js";
import redeem from "../api/redeem.js";
import paypalOrder from "../api/paypal-order.js";
import paypalCapture from "../api/paypal-capture.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const port = Number(process.env.PORT) || 3000;

const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "4.5mb" }));

app.post("/api/create-video", createVideo);
app.get("/api/video-status", videoStatus);
app.get("/api/download", download);
app.get("/api/paywall-config", paywallConfig);
app.get("/api/account", account);
app.post("/api/redeem", redeem);
app.post("/api/paypal-order", paypalOrder);
app.post("/api/paypal-capture", paypalCapture);

app.use(express.static(root, { dotfiles: "deny", index: "index.html" }));

app.use(function (err, req, res, _next) {
  if (err && (err.type === "entity.too.large" || err.status === 413)) {
    return res.status(413).json({
      message: "照片太大了，請選擇較小的照片。",
    });
  }
  console.error("[dev]", err);
  res.status(err?.status || 400).json({
    message: "我們無法讀取這個請求，請再試一次。",
  });
});

app.listen(port, function () {
  console.log(`我們的故事 running at http://localhost:${port}`);
});
