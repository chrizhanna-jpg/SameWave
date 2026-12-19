#!/usr/bin/env node
/**
 * Expo web sign-in bootstrap against the hosted API + Clerk test instance.
 *
 * Requires Metro on BASE_URL with release-like env (see eas-preview-update.sh).
 * Optional full email-code flow: CLERK_TEST_EMAIL (+clerk_test address).
 */
import { chromium } from "playwright";

const base = (process.env.PLAYWRIGHT_BASE_URL ?? "http://127.0.0.1:8081").replace(/\/$/, "");
const testEmail = (process.env.CLERK_TEST_EMAIL ?? "").trim();
const timeoutMs = 90_000;

async function waitForSignInReady(page) {
  await page.goto(`${base}/sign-in`, { waitUntil: "domcontentloaded", timeout: timeoutMs });
  await page.waitForFunction(
    () => {
      const t = document.body?.innerText ?? "";
      if (/Can't reach SameWave/i.test(t)) return false;
      return /Sign in to continue/i.test(t);
    },
    { timeout: 75_000 },
  );
}

async function emailCodeSignIn(page) {
  await page.getByRole("button", { name: /email/i }).click();
  await page.locator('input[type="email"], input[autocomplete="email"]').first().fill(testEmail);
  await page.getByRole("button", { name: /send|code/i }).click();
  await page.waitForFunction(
    () => /Enter the code|code from your email/i.test(document.body?.innerText ?? ""),
    { timeout: 30_000 },
  );
  await page.locator('input[type="text"], input[inputmode="numeric"]').last().fill("424242");
  await page.getByRole("button", { name: /verify|continue|sign in/i }).click();
  await page.waitForFunction(
    () => {
      const t = document.body?.innerText ?? "";
      return (
        /Capture a moment/i.test(t) ||
        /Getting your account ready/i.test(t) ||
        /Choose your country/i.test(t) ||
        /Where do you live/i.test(t)
      );
    },
    { timeout: 90_000 },
  );
}

const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage();
  await waitForSignInReady(page);
  await page.screenshot({
    path: "/opt/cursor/artifacts/playwright-sign-in-ready.png",
    fullPage: true,
  });
  if (testEmail) {
    try {
      await emailCodeSignIn(page);
      await page.screenshot({
        path: "/opt/cursor/artifacts/playwright-sign-in-complete.png",
        fullPage: true,
      });
      console.log("playwright-sign-in: ok (email flow)");
    } catch (error) {
      await page.screenshot({
        path: "/opt/cursor/artifacts/playwright-sign-in-email-blocked.png",
        fullPage: true,
      });
      console.warn(
        "playwright-sign-in: bootstrap ok; email step did not complete:",
        error instanceof Error ? error.message : error,
      );
    }
  } else {
    console.log("playwright-sign-in: ok (bootstrap only)");
  }
} finally {
  await browser.close();
}