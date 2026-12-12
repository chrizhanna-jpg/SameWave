#!/usr/bin/env node
/**
 * Expo web: deep-linking to /home while signed out must redirect to /sign-in
 * (Stack.Protected empty-shell regression).
 *
 * Usage (from artifacts/same-same):
 *   node scripts/playwright-launch-gate.mjs [baseUrl]
 * Default baseUrl: http://127.0.0.1:8081
 */
import { chromium } from "playwright";

const base = (process.argv[2] ?? "http://127.0.0.1:8081").replace(/\/$/, "");
const timeoutMs = 45_000;

async function waitForBundle(page) {
  await page.goto(base, { waitUntil: "domcontentloaded", timeout: timeoutMs });
  await page.waitForFunction(
    () => document.body?.innerText?.length > 20,
    { timeout: timeoutMs },
  );
}

const GATE_COPY =
  /Sign in to continue|Still connecting|Getting your account ready|Loading your account|Where do you live|Choose your country|Can't reach SameWave|Couldn't finish signing in|Go to sign in/i;

/** Empty-shell regression: blocked /home must show a gate screen, not a bare scene. */
async function assertNotEmptyShell(page, deepPath) {
  await page.goto(`${base}${deepPath}`, { waitUntil: "domcontentloaded", timeout: timeoutMs });
  await page.waitForFunction(
    () => {
      const t = document.body?.innerText ?? "";
      return t.length > 40;
    },
    { timeout: 20_000 },
  );
  const text = await page.innerText("body");
  if (!GATE_COPY.test(text)) {
    throw new Error(
      `Expected gate copy after ${deepPath}, got: ${text.slice(0, 320).replace(/\s+/g, " ")}`,
    );
  }
}

const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage();
  await waitForBundle(page);
  await assertNotEmptyShell(page, "/home");
  await assertNotEmptyShell(page, "/(tabs)/home");
  await assertNotEmptyShell(page, "/country");
  await assertNotEmptyShell(page, "/starting");
  await page.screenshot({
    path: "/opt/cursor/artifacts/playwright-launch-gate-home.png",
    fullPage: true,
  });
  console.log("playwright-launch-gate: ok");
} finally {
  await browser.close();
}