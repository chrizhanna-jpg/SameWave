#!/usr/bin/env node
/**
 * Phone-portrait PNG (+ optional short webm) of the post-sign-in waiting UI.
 *
 * Prereq: Metro web — e.g. `npx expo start --web --port 8081` from artifacts/same-same.
 *
 * Usage:
 *   EXPO_PUBLIC_POST_SIGNIN_CAPTURE=1 npx expo start --web --port 8081
 *   node scripts/capture-post-signin-wait.mjs [baseUrl]
 */
import { mkdirSync } from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const base = (process.argv[2] ?? "http://127.0.0.1:8081").replace(/\/$/, "");
const outDir = "/opt/cursor/artifacts";
const pngPath = path.join(outDir, "post-signin-wait-screen.png");
const slowPngPath = path.join(outDir, "post-signin-wait-slow.png");
const videoDir = path.join(outDir, "post-signin-wait-video");
const timeoutMs = 60_000;
const POST_SIGNIN_SLOW_HINT_DELAY_MS = 8_000;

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
  const capturePath = "/";
  await page.goto(`${base}${capturePath}`, {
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

  const slowPage = await browser.newPage({
    viewport: VIEWPORT,
    deviceScaleFactor: SCALE,
  });
  await slowPage.goto(`${base}${capturePath}`, {
    waitUntil: "domcontentloaded",
    timeout: timeoutMs,
  });
  const slowHintTimeoutMs = Math.max(timeoutMs, POST_SIGNIN_SLOW_HINT_DELAY_MS + 5_000);
  await slowPage.waitForFunction(
    () =>
      /Taking a little longer than usual/.test(document.body?.innerText ?? ""),
    { timeout: slowHintTimeoutMs },
  );
  await slowPage.waitForTimeout(500);
  await slowPage.screenshot({ path: slowPngPath, fullPage: false, type: "png" });
  await slowPage.close();
  console.log(`slow screenshot: ${slowPngPath}`);
} finally {
  await browser.close();
}