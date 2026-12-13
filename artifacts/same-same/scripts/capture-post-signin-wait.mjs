#!/usr/bin/env node
/**
 * Phone-portrait PNG (+ optional short webm) of the post-sign-in waiting UI.
 *
 * Prereq: Metro web — e.g. `npx expo start --web --port 8081` from artifacts/same-same.
 *
 * Usage:
 *   node scripts/capture-post-signin-wait.mjs [baseUrl]
 */
import { mkdirSync } from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const base = (process.argv[2] ?? "http://127.0.0.1:8081").replace(/\/$/, "");
const outDir = "/opt/cursor/artifacts";
const pngPath = path.join(outDir, "post-signin-wait-screen.png");
const videoDir = path.join(outDir, "post-signin-wait-video");
const timeoutMs = 60_000;

/** Typical phone portrait (logical px); deviceScaleFactor yields ~1170×2532 PNG. */
const VIEWPORT = { width: 390, height: 844 };
const SCALE = 3;

mkdirSync(outDir, { recursive: true });
mkdirSync(videoDir, { recursive: true });

const browser = await chromium.launch({ headless: true });
try {
  const context = await browser.newContext({
    viewport: VIEWPORT,
    deviceScaleFactor: SCALE,
    recordVideo: {
      dir: videoDir,
      size: { width: VIEWPORT.width, height: VIEWPORT.height },
    },
  });
  const page = await context.newPage();
  await page.goto(`${base}/post-signin-wait-shot`, {
    waitUntil: "domcontentloaded",
    timeout: timeoutMs,
  });
  await page.waitForFunction(
    () => {
      const label = document.querySelector('[aria-label="SameWave"]');
      return Boolean(label && label.getBoundingClientRect().width > 40);
    },
    { timeout: timeoutMs },
  );
  await page.waitForTimeout(900);
  await page.screenshot({ path: pngPath, fullPage: false, type: "png" });
  await page.waitForTimeout(2800);
  await context.close();
  const video = page.video();
  let videoPath = null;
  if (video) {
    videoPath = path.join(outDir, "post-signin-wait-waves.webm");
    await video.saveAs(videoPath);
  }
  console.log(`screenshot: ${pngPath}`);
  if (videoPath) console.log(`video: ${videoPath}`);
} finally {
  await browser.close();
}