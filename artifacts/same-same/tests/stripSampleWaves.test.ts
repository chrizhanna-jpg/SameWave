/**
 * Preview-only Waves must leave AppState when TEST_PHOTOS is off;
 * real /echoes/mine Waves stay.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import type { Wave } from "../core/types";
import {
  isPreviewOnlyWave,
  isPreviewOnlyWaveId,
  stripPreviewOnlyIds,
  stripPreviewOnlyPairKeys,
  stripPreviewOnlyRememberedAt,
  stripPreviewOnlyWaves,
} from "../core/stripSampleWaves";
import { wavePhotoPairKey } from "../core/waves";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");

const real = (id: string): Wave => ({
  id,
  formedAt: "2026-12-04T20:00:00.000Z",
  mine: {
    photoId: `${id}-mine`,
    uri: `https://cdn/${id}-mine.jpg`,
    countryCode: "GB",
    takenAt: "2026-12-04T19:00:00.000Z",
  },
  theirs: {
    photoId: `${id}-theirs`,
    uri: `https://cdn/${id}-theirs.jpg`,
    countryCode: "IE",
    takenAt: "2026-12-04T19:30:00.000Z",
  },
});

const sample = (suffix: string): Wave => ({
  id: `test_wave_${suffix}`,
  formedAt: "2026-11-20T12:00:00.000Z",
  mine: {
    photoId: "test_sample_01",
    uri: null,
    countryCode: "GB",
    takenAt: "2026-11-20T11:00:00.000Z",
    lat: 51.5,
    lng: -0.12,
  },
  theirs: {
    photoId: "test_sample_08",
    uri: null,
    countryCode: "JP",
    takenAt: "2026-11-20T11:10:00.000Z",
    lat: 35.67,
    lng: 139.65,
  },
});

test("isPreviewOnlyWaveId matches test_wave_* and preview map fixtures only", () => {
  assert.equal(isPreviewOnlyWaveId("test_wave_kinship_week_country"), true);
  assert.equal(isPreviewOnlyWaveId("test_wave_r2_kinship_same_day_planet"), true);
  assert.equal(isPreviewOnlyWaveId("preview-demo-my-wave-na-1"), true);
  assert.equal(isPreviewOnlyWaveId("preview-global-wave-na-2"), true);
  assert.equal(isPreviewOnlyWaveId("4ffe6525-0ab4-4dce-88ba-1a70888c809f"), false);
  assert.equal(isPreviewOnlyWaveId("preview-inbox-offer-1"), false);
});

test("stripPreviewOnlyWaves drops samples when off and keeps them when on", () => {
  const liveA = real("4ffe6525-0ab4-4dce-88ba-1a70888c809f");
  const liveB = real("b06ac517-7d7d-4862-856c-ef03e54e690e");
  const fixture = sample("kinship_year_planet");
  const mixed = [liveA, fixture, liveB];

  const off = stripPreviewOnlyWaves(mixed, false);
  assert.deepEqual(
    off.map((w) => w.id),
    [liveA.id, liveB.id],
  );

  const on = stripPreviewOnlyWaves(mixed, true);
  assert.deepEqual(
    on.map((w) => w.id),
    [liveA.id, fixture.id, liveB.id],
  );
});

test("isPreviewOnlyWave also drops UUID Waves that still hold sample photo ids", () => {
  const sticky: Wave = {
    ...real("aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee"),
    mine: {
      photoId: "test_sample_01",
      uri: null,
      countryCode: "GB",
      takenAt: "2026-11-20T11:00:00.000Z",
    },
    theirs: {
      photoId: "test_sample_08",
      uri: null,
      countryCode: "JP",
      takenAt: "2026-11-20T11:10:00.000Z",
    },
  };
  assert.equal(isPreviewOnlyWaveId(sticky.id), false);
  assert.equal(isPreviewOnlyWave(sticky), true);
  assert.deepEqual(
    stripPreviewOnlyWaves([sticky, real("11111111-2222-3333-4444-555555555555")], false).map(
      (w) => w.id,
    ),
    ["11111111-2222-3333-4444-555555555555"],
  );
});

test("stripPreviewOnlyRememberedAt and pair keys leave real Wave protects", () => {
  const live = real("339dd0ea-6b3e-463d-acb2-1d9bcd042533");
  const fixture = sample("kinship_week_planet");
  const remembered = new Map<string, number>([
    [live.id, 100],
    [fixture.id, 200],
  ]);
  const pairs = new Set([wavePhotoPairKey(live), wavePhotoPairKey(fixture)]);

  const atOff = stripPreviewOnlyRememberedAt(remembered, false);
  assert.deepEqual([...atOff.keys()], [live.id]);
  assert.equal(atOff.get(live.id), 100);

  const pairsOff = stripPreviewOnlyPairKeys(pairs, [live, fixture], false);
  assert.equal(pairsOff.has(wavePhotoPairKey(live)), true);
  assert.equal(pairsOff.has(wavePhotoPairKey(fixture)), false);

  const atOn = stripPreviewOnlyRememberedAt(remembered, true);
  assert.equal(atOn.size, 2);
  const pairsOn = stripPreviewOnlyPairKeys(pairs, [live, fixture], true);
  assert.equal(pairsOn.size, 2);

  assert.deepEqual(stripPreviewOnlyIds([live.id, fixture.id], false), [live.id]);
  assert.deepEqual(stripPreviewOnlyIds([live.id, fixture.id], true), [
    live.id,
    fixture.id,
  ]);
});

test("AppState strips preview Waves on load/merge/storage when TEST_PHOTOS is off", () => {
  const app = readFileSync(path.join(root, "state/AppState.tsx"), "utf8");
  assert.match(app, /stripPreviewOnlyWaves/);
  assert.match(app, /prunePreviewOnlyWaveProtect/);
  assert.match(app, /wavesForStorage/);
  assert.match(app, /testPhotosBuildEnabled\(\)/);
  assert.match(app, /mergeIncomingWaves/);
  assert.match(app, /purgePreviewOnlyWaves/);
  // Storage path must strip samples so they cannot resurrect.
  assert.match(app, /stripPreviewOnlyWaves\(waves,\s*testPhotosBuildEnabled\(\)\)/);
  const waves = readFileSync(path.join(root, "app/(tabs)/waves.tsx"), "utf8");
  assert.match(waves, /purgePreviewOnlyWaves\(\)/);
  assert.match(waves, /stripPreviewOnlyWaves\(/);
});

test("stripSampleWaves never imports Metro-stubbed sampleIds helpers", () => {
  const src = readFileSync(path.join(root, "core/stripSampleWaves.ts"), "utf8");
  // Metro replaces assets/test-photos/sampleIds with stub.disabled.js when
  // TEST_PHOTOS is off — those helpers always return false there. Prefixes
  // must be inlined so Expo Go preview actually strips test_wave_*.
  assert.doesNotMatch(src, /from ["'].*test-photos\/sampleIds["']/);
  assert.doesNotMatch(src, /import\s*\{[^}]*isSample(?:Wave|Photo)Id/);
  assert.match(src, /SAMPLE_WAVE_ID_PREFIX\s*=\s*"test_wave_"/);
  assert.match(src, /SAMPLE_PHOTO_ID_PREFIX\s*=\s*"test_sample_"/);
  assert.match(src, /stub\.disabled|do not import sampleIds/);
});
