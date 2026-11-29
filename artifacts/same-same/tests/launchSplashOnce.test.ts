/**
 * Launch splash + swoosh must play once per JS session — remounts / Strict
 * Mode / focus must not restart the overlay or its sound.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  launchSplashLimitRemainingMs,
  launchSplashMinRemainingMs,
  markLaunchSplashUiConsumed,
  noteLaunchSplashStarted,
  peekLaunchSplashSoundConsumed,
  peekLaunchSplashUiConsumed,
  resetLaunchSplashSessionForTests,
  tryClaimLaunchSplashSound,
} from "../core/launchSplashSession";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");

test("launch sound claim is once per session", () => {
  resetLaunchSplashSessionForTests();
  assert.equal(peekLaunchSplashSoundConsumed(), false);
  assert.equal(tryClaimLaunchSplashSound(), true);
  assert.equal(peekLaunchSplashSoundConsumed(), true);
  assert.equal(tryClaimLaunchSplashSound(), false);
  resetLaunchSplashSessionForTests();
});

test("launch UI consume survives simulated remount", () => {
  resetLaunchSplashSessionForTests();
  assert.equal(peekLaunchSplashUiConsumed(), false);
  markLaunchSplashUiConsumed();
  assert.equal(peekLaunchSplashUiConsumed(), true);
  assert.equal(peekLaunchSplashUiConsumed(), true);
  resetLaunchSplashSessionForTests();
  assert.equal(peekLaunchSplashUiConsumed(), false);
});

test("splash start clock does not reset on remount", () => {
  resetLaunchSplashSessionForTests();
  const t0 = 1_000_000;
  assert.equal(noteLaunchSplashStarted(t0), t0);
  assert.equal(noteLaunchSplashStarted(t0 + 500), t0);
  assert.equal(launchSplashMinRemainingMs(1600, t0 + 500), 1100);
  assert.equal(launchSplashLimitRemainingMs(4000, t0 + 500), 3500);
  assert.equal(launchSplashMinRemainingMs(1600, t0 + 2000), 0);
  assert.equal(launchSplashLimitRemainingMs(4000, t0 + 5000), 0);
  resetLaunchSplashSessionForTests();
});

test("wiring: RootLayout, LaunchSplash, sound use the session gates", () => {
  const layout = readFileSync(path.join(root, "app/_layout.tsx"), "utf8");
  const splash = readFileSync(path.join(root, "components/LaunchSplash.tsx"), "utf8");
  const sound = readFileSync(path.join(root, "device/sound.ts"), "utf8");

  assert.match(layout, /peekLaunchSplashUiConsumed/);
  assert.match(layout, /markLaunchSplashUiConsumed/);
  assert.match(layout, /launchSplashMinRemainingMs/);
  assert.match(layout, /launchSplashLimitRemainingMs/);
  assert.match(layout, /useState\(\(\) => peekLaunchSplashUiConsumed\(\)\)/);

  assert.match(splash, /fromLaunch: true/);
  assert.match(splash, /layoutNotified/);

  assert.match(sound, /tryClaimLaunchSplashSound/);
  assert.match(sound, /peekLaunchSplashSoundConsumed/);
  const claimIdx = sound.indexOf("tryClaimLaunchSplashSound()");
  const awaitIdx = sound.indexOf("await setPlaybackMode()", claimIdx);
  assert.ok(claimIdx >= 0 && awaitIdx > claimIdx, "claim must precede await");
});
