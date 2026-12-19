import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  CAPTURE_FIX_TIMEOUT_MS,
  FRESH_FIX_MAX_AGE_MS,
  WARM_FIX_MAX_ACCURACY_M,
  isReasonableAccuracy,
  pickBestFix,
  warmFixReadyForShutter,
} from "../core/locationFix";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");

test("warm shutter fast path accepts only fresh, accurate fixes", () => {
  const now = 20_000_000;
  const warm = {
    coords: { latitude: 37.77, longitude: -122.42 },
    atMs: now - 15_000,
    accuracyM: 35,
  };
  assert.equal(warmFixReadyForShutter(warm, now), true);
  assert.equal(
    warmFixReadyForShutter({ ...warm, atMs: now - FRESH_FIX_MAX_AGE_MS - 1 }, now),
    false,
  );
  assert.equal(
    warmFixReadyForShutter({ ...warm, accuracyM: WARM_FIX_MAX_ACCURACY_M + 1 }, now),
    false,
  );
  assert.equal(isReasonableAccuracy(null), true);
});

test("stale or missing warm fix forces live acquisition at shutter", () => {
  const now = 30_000_000;
  const staleWarm = {
    coords: { latitude: 52.2, longitude: 21.0 },
    atMs: now - FRESH_FIX_MAX_AGE_MS - 60_000,
    accuracyM: 10,
  };
  assert.equal(warmFixReadyForShutter(staleWarm, now), false);
  const live = {
    coords: { latitude: 52.21, longitude: 21.01 },
    atMs: now,
    accuracyM: 40,
  };
  assert.deepEqual(
    pickBestFix({ nowMs: now, warm: staleWarm, lastKnown: null, current: live }),
    live,
  );
  assert.equal(
    pickBestFix({ nowMs: now, warm: null, lastKnown: null, current: null }),
    null,
  );
});

test("camera capture wiring: warm after permission, snap-first shutter, cleanup", () => {
  const capture = readFileSync(path.join(root, "app/capture.tsx"), "utf8");
  const loc = readFileSync(path.join(root, "device/location.ts"), "utf8");

  assert.match(capture, /permission\?\.granted[\s\S]*warmLocation\(\)/);
  assert.match(capture, /stopLocationWarmup\(\)/);
  assert.match(capture, /peekWarmCoords\(\)/);
  assert.match(capture, /captureShotUri/);
  assert.doesNotMatch(capture, /resolveCountryForCameraCapture/);
  assert.match(capture, /label="Open Settings"/);
  assert.doesNotMatch(capture, /countryFromLocale|countryHere/);

  assert.match(loc, /warmFixReadyForShutter/);
  assert.match(loc, /watchPositionAsync/);
  assert.match(loc, /resolveCountryForCameraCapture/);
  assert.match(loc, /resetLocationWarmStateForTests/);
  assert.match(loc, /warm\.watch\.remove/);
});