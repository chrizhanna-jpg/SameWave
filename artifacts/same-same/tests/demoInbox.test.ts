import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  countDemoPendingOffers,
  countDemoUnopenedWaves,
  demoInboxBuildEnabled,
  demoInboxDefaultSeenWaveIds,
  mergeDemoInboxOffers,
  mergeDemoInboxWaves,
  resetDemoInboxForTests,
  peekDemoRippleRemovedNotice,
  removeDemoUpload,
  resetDemoRippleRemovedNoticeForTests,
  isDemoUploadRemoved,
} from "../core/demoInbox";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");
const demoOn = process.env.EXPO_PUBLIC_DEMO_INBOX === "1";

test("demoInboxBuildEnabled mirrors EXPO_PUBLIC_DEMO_INBOX", () => {
  assert.equal(demoInboxBuildEnabled(), demoOn);
});

test("demo inbox injects 3 Ripples and 3 caught Waves when enabled", () => {
  resetDemoInboxForTests();
  if (!demoOn) {
    assert.equal(mergeDemoInboxOffers([]).length, 0);
    assert.equal(mergeDemoInboxWaves([]).length, 0);
    return;
  }
  assert.equal(mergeDemoInboxOffers([]).length, 3);
  assert.equal(mergeDemoInboxWaves([]).length, 3);
  assert.equal(countDemoPendingOffers(), 3);
  const seen = demoInboxDefaultSeenWaveIds();
  assert.equal(seen.length, 1);
  assert.equal(countDemoUnopenedWaves(seen), 2);
});

test("TabBar and waves screen wire demo inbox merges", () => {
  const bar = readFileSync(path.join(root, "components/TabBar.tsx"), "utf8");
  const waves = readFileSync(path.join(root, "app/(tabs)/waves.tsx"), "utf8");
  const app = readFileSync(path.join(root, "state/AppState.tsx"), "utf8");
  assert.match(bar, /demoInboxBuildEnabled/);
  assert.match(bar, /countDemoPendingOffers/);
  assert.match(bar, /countDemoUnopenedWaves/);
  assert.match(waves, /mergeDemoInboxOffers/);
  assert.match(waves, /mergeDemoInboxWaves/);
  assert.match(waves, /bundledInboxThumb/);
  assert.match(waves, /demoBundledThumbForPhotoId/);
  assert.match(app, /resolveDemoOffer/);
  assert.match(app, /demoInboxDefaultSeenWaveIds/);
});

test("production eas profile does not set EXPO_PUBLIC_DEMO_INBOX", () => {
  const eas = readFileSync(path.join(root, "eas.json"), "utf8");
  assert.doesNotMatch(eas, /EXPO_PUBLIC_DEMO_INBOX/);
});

test("demo remove upload hides demo photo locally", () => {
  resetDemoInboxForTests();
  if (!demoOn) {
    removeDemoUpload("demo_photo_01");
    assert.equal(isDemoUploadRemoved("demo_photo_01"), false);
    return;
  }
  removeDemoUpload("demo_photo_01");
  assert.equal(isDemoUploadRemoved("demo_photo_01"), true);
  assert.equal(countDemoPendingOffers(), 2);
  assert.equal(peekDemoRippleRemovedNotice(), true);
  resetDemoRippleRemovedNoticeForTests();
  assert.equal(peekDemoRippleRemovedNotice(), false);
});

test("metro allows demo inbox JPEG requires without full TEST_PHOTOS", () => {
  const metro = readFileSync(path.join(root, "metro.config.js"), "utf8");
  assert.match(metro, /EXPO_PUBLIC_DEMO_INBOX/);
  assert.match(metro, /allowTestPhotoAssets/);
});