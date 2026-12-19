#!/usr/bin/env node
/**
 * Screenshots for build 64 review artifacts.
 *
 * Prereq: Metro web on baseUrl (dev routes under app/*-capture.tsx).
 */
import { mkdirSync } from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const base = (process.argv[2] ?? "http://127.0.0.1:8081").replace(/\/$/, "");
const outDir = "/opt/cursor/artifacts";
const VIEWPORT = { width: 390, height: 844 };
const SCALE = 3;
const POST_SIGNIN_SLOW_HINT_DELAY_MS = 8_000;

mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch({ headless: true });

async function shot(page, url, waitMs, outPath, waitText) {
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 90_000 });
  if (waitText) {
    await page.waitForFunction(
      (needle) => (document.body?.innerText ?? "").includes(needle),
      waitText,
      { timeout: POST_SIGNIN_SLOW_HINT_DELAY_MS + 15_000 },
    );
  } else if (waitMs) {
    await page.waitForTimeout(waitMs);
  }
  await page.screenshot({ path: outPath, fullPage: false, type: "png" });
  console.log(outPath);
}

try {
  const ctx = await browser.newContext({
    viewport: VIEWPORT,
    deviceScaleFactor: SCALE,
  });
  const page = await ctx.newPage();
  await shot(
    page,
    `${base}/post-signin-wait-capture`,
    null,
    path.join(outDir, "post-signin-wait-slow.png"),
    "Taking a little longer than usual",
  );
  await ctx.close();

  const page2 = await browser.newPage({
    viewport: VIEWPORT,
    deviceScaleFactor: SCALE,
  });
  await shot(
    page2,
    `${base}/capture-location-problem-capture`,
    800,
    path.join(outDir, "capture-location-permission-message.png"),
    "Open Settings",
  );
  await page2.close();
} finally {
  await browser.close();
}