import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  CAPTURE_FIX_TIMEOUT_MS,
  FRESH_FIX_MAX_AGE_MS,
  GETTING_LOCATION_MESSAGE,
  STALE_FIX_MAX_AGE_MS,
  WARM_FIX_TIMEOUT_MS,
  isFreshFix,
  isReasonableAccuracy,
  isUsableCoords,
  pickBestFix,
  warmFixReadyForShutter,
} from "../core/locationFix";

const here = path.dirname(fileURLToPath(import.meta.url));

test("isUsableCoords rejects missing, NaN, out-of-range, and 0,0", () => {
  assert.equal(isUsableCoords(null), false);
  assert.equal(isUsableCoords({ latitude: NaN, longitude: 1 }), false);
  assert.equal(isUsableCoords({ latitude: 91, longitude: 0 }), false);
  assert.equal(isUsableCoords({ latitude: 0, longitude: 0 }), false);
  assert.equal(isUsableCoords({ latitude: 51.5, longitude: -0.1 }), true);
});

test("isFreshFix covers cold-start age windows", () => {
  const now = 1_000_000;
  assert.equal(isFreshFix(now - 1_000, now, FRESH_FIX_MAX_AGE_MS), true);
  assert.equal(isFreshFix(now - FRESH_FIX_MAX_AGE_MS - 1, now, FRESH_FIX_MAX_AGE_MS), false);
  assert.equal(isFreshFix(now + 5_000, now, FRESH_FIX_MAX_AGE_MS), false);
  assert.equal(
    isFreshFix(now - STALE_FIX_MAX_AGE_MS + 1, now, STALE_FIX_MAX_AGE_MS),
    true,
  );
});

test("pickBestFix prefers fresh warm over stale last-known; never invents", () => {
  const now = 5_000_000;
  const warm = {
    coords: { latitude: 51.5, longitude: -0.12 },
    atMs: now - 5_000,
  };
  const staleLast = {
    coords: { latitude: 48.8, longitude: 2.3 },
    atMs: now - 10 * 60 * 1000,
  };
  assert.deepEqual(
    pickBestFix({ nowMs: now, warm, lastKnown: staleLast, current: null }),
    warm,
  );

  // Late current fix wins when nothing is fresh.
  const lateCurrent = {
    coords: { latitude: 40.7, longitude: -74.0 },
    atMs: now,
  };
  assert.deepEqual(
    pickBestFix({
      nowMs: now,
      warm: null,
      lastKnown: staleLast,
      current: lateCurrent,
    }),
    lateCurrent,
  );

  // Timeout / no fixes → null (caller shows the real GPS warning).
  assert.equal(
    pickBestFix({ nowMs: now, warm: null, lastKnown: null, current: null }),
    null,
  );

  // Stale last-known is acceptable only when no current arrives.
  assert.deepEqual(
    pickBestFix({
      nowMs: now,
      warm: null,
      lastKnown: staleLast,
      current: null,
    }),
    staleLast,
  );

  // Too old even for stale window → null.
  assert.equal(
    pickBestFix({
      nowMs: now,
      warm: null,
      lastKnown: { coords: staleLast.coords, atMs: now - STALE_FIX_MAX_AGE_MS - 1 },
      current: null,
    }),
    null,
  );
});

test("capture waits with Getting location… and warms GPS after camera permission", () => {
  const capture = readFileSync(path.join(here, "../app/capture.tsx"), "utf8");
  assert.match(capture, /permission\?\.granted[\s\S]*warmLocation\(\)/);
  assert.match(capture, /stopLocationWarmup\(\)/);
  assert.match(capture, /GETTING_LOCATION_MESSAGE/);
  assert.match(capture, /setStatus\(GETTING_LOCATION_MESSAGE\)/);
  assert.match(capture, /resolveCountryForCameraCapture/);
  assert.match(capture, /CAPTURE_FIX_TIMEOUT_MS/);
  // Library path still gated separately — not weakened.
  assert.match(capture, /libraryMissingGps|chooseFromLibrary/);
});

test("location module starts watch/current warm-up and uses capture timeout", () => {
  const loc = readFileSync(path.join(here, "../device/location.ts"), "utf8");
  assert.match(loc, /watchPositionAsync/);
  assert.match(loc, /getCurrentPositionAsync/);
  assert.match(loc, /getLastKnownPositionAsync/);
  assert.match(loc, /warmLocation/);
  assert.match(loc, /stopLocationWarmup/);
  assert.match(loc, /CAPTURE_FIX_TIMEOUT_MS|WARM_FIX_TIMEOUT_MS/);
  assert.match(loc, /Accuracy\.Balanced/);
});

test("warmFixReadyForShutter and accuracy gate cold fixes", () => {
  const now = 1_000_000;
  const fix = {
    coords: { latitude: 1, longitude: 2 },
    atMs: now - 1_000,
    accuracyM: 100,
  };
  assert.equal(warmFixReadyForShutter(fix, now), true);
  assert.equal(isReasonableAccuracy(500), true);
  assert.equal(isReasonableAccuracy(50_000), false);
});

test("timeout budgets leave room for a late cold-open fix", () => {
  assert.ok(CAPTURE_FIX_TIMEOUT_MS >= 10_000);
  assert.ok(WARM_FIX_TIMEOUT_MS >= 5_000);
  assert.equal(GETTING_LOCATION_MESSAGE, "Getting location…");
});
