/**
 * Build 93: Planet All Waves hydrates from cache, prefetches at boot, and
 * keeps a previous listing when `/echoes/planet-waves` fails.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  applyPlanetWavesFetchFailure,
  applyPlanetWavesFetchSuccess,
  BUILD_93_PLANET_ALL_WAVES_MARKER,
  hydratePlanetWavesFromStorage,
  PLANET_WAVES_STORAGE_NAME,
  selectPlanetAllWaves,
} from "../core/planetAllWavesCache";
import type { Wave } from "../core/types";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");
const appState = readFileSync(path.join(root, "state/AppState.tsx"), "utf8");
const mapTab = readFileSync(path.join(root, "app/(tabs)/map.tsx"), "utf8");

function wave(id: string): Wave {
  return {
    id,
    formedAt: "2026-12-01T00:00:00.000Z",
    mine: {
      photoId: `${id}-mine`,
      uri: null,
      countryCode: "IE",
      captureCountryCode: "IE",
      countrySource: "photo",
      takenAt: "2026-12-01T00:00:00.000Z",
      theme: null,
      emotion: null,
    },
    theirs: {
      photoId: `${id}-theirs`,
      uri: null,
      countryCode: "GB",
      captureCountryCode: "GB",
      countrySource: "photo",
      takenAt: "2026-12-01T00:00:00.000Z",
      theme: null,
      emotion: null,
    },
  };
}

test("BUILD_93 ship marker and account-scoped planetWaves cache key", () => {
  assert.equal(
    BUILD_93_PLANET_ALL_WAVES_MARKER,
    "samewave-build-93-planet-all-waves-cache",
  );
  assert.equal(PLANET_WAVES_STORAGE_NAME, "planetWaves");
  assert.match(appState, /BUILD_93_PLANET_ALL_WAVES_MARKER/);
  assert.match(appState, /PLANET_WAVES_STORAGE_NAME/);
  assert.match(appState, /accountKey\(accountId, PLANET_WAVES_STORAGE_NAME\)/);
  assert.match(mapTab, /BUILD_93_PLANET_ALL_WAVES_MARKER/);
});

test("Planet All Waves hydrates from AsyncStorage before listPlanetWaves resolves", () => {
  const cached = [wave("cached-global-1"), wave("cached-global-2")];
  const hydrated = hydratePlanetWavesFromStorage(cached);
  assert.equal(hydrated.planetWavesKnown, true);
  assert.deepEqual(
    hydrated.planetWaves.map((item) => item.id),
    ["cached-global-1", "cached-global-2"],
  );
  const painted = selectPlanetAllWaves({
    planetWaves: hydrated.planetWaves,
    planetWavesKnown: hydrated.planetWavesKnown,
    mineWaves: [wave("mine-only")],
  });
  assert.deepEqual(
    painted.map((item) => item.id),
    ["cached-global-1", "cached-global-2"],
  );
  assert.match(appState, /hydratePlanetWavesFromStorage/);
  assert.match(appState, /savedPlanetWaves/);
  assert.match(appState, /planetWaves: bootPlanet\.planetWaves/);
});

test("boot/sync prefetches listPlanetWaves without waiting for Planet tab focus", () => {
  assert.match(appState, /refreshPlanetWaves/);
  assert.match(appState, /backend\.listPlanetWaves\(\)/);
  assert.match(appState, /void refreshPlanetWavesRef\.current\(\)/);
  assert.match(appState, /void refreshPlanetWaves\(\)/);
  const bootPrefetch = appState.indexOf("void refreshPlanetWavesRef.current()");
  const readyCommitted = appState.indexOf('diagnostics.mark("ready_committed")');
  assert.ok(readyCommitted >= 0 && bootPrefetch > readyCommitted);
  const runSyncPrefetch = appState.indexOf("void refreshPlanetWaves()");
  const inboxFetch = appState.indexOf("backend.listOffers()");
  assert.ok(runSyncPrefetch >= 0 && inboxFetch > runSyncPrefetch);
  assert.match(mapTab, /refreshPlanetWaves\(\{\s*force:\s*true\s*\}\)/);
  assert.doesNotMatch(mapTab, /backend\.listPlanetWaves/);
});

test("failed/401 listPlanetWaves keeps cached All Waves and does not mark catalog empty", () => {
  const cached = [wave("kept-1")];
  const afterError = applyPlanetWavesFetchFailure({
    planetWaves: cached,
    planetWavesKnown: true,
  });
  assert.equal(afterError.planetWavesKnown, true);
  assert.deepEqual(
    afterError.planetWaves.map((item) => item.id),
    ["kept-1"],
  );

  const unknownEmpty = applyPlanetWavesFetchFailure({
    planetWaves: [],
    planetWavesKnown: false,
  });
  assert.equal(unknownEmpty.planetWavesKnown, false);
  assert.equal(unknownEmpty.planetWaves.length, 0);

  const successEmpty = applyPlanetWavesFetchSuccess([]);
  assert.equal(successEmpty.planetWavesKnown, true);
  assert.equal(successEmpty.planetWaves.length, 0);

  assert.match(appState, /applyPlanetWavesFetchFailure/);
  assert.doesNotMatch(
    mapTab,
    /catch \{\s*if \(!cancelled\) setPlanetWavesKnown\(true\);/,
  );
});

test("new users with empty My Waves still render global All Waves", () => {
  const global = [wave("global-a"), wave("global-b")];
  const painted = selectPlanetAllWaves({
    planetWaves: global,
    planetWavesKnown: true,
    mineWaves: [],
  });
  assert.deepEqual(
    painted.map((item) => item.id),
    ["global-a", "global-b"],
  );
  const hydratedEmptyMine = selectPlanetAllWaves({
    planetWaves: global,
    planetWavesKnown: true,
    mineWaves: [],
  });
  assert.equal(hydratedEmptyMine.length, 2);
  assert.match(mapTab, /selectPlanetAllWaves/);
  assert.match(mapTab, /mineWaves: scopedMineWaves/);
});

test("Planet focus does not cancel in-flight All Waves fetch or wipe cache", () => {
  const focusBlock = mapTab.slice(
    mapTab.indexOf("useFocusEffect("),
    mapTab.indexOf("const confirmPlanetCountry"),
  );
  assert.match(focusBlock, /refreshPlanetWaves/);
  assert.doesNotMatch(focusBlock, /cancelled = true/);
  assert.doesNotMatch(focusBlock, /setPlanetWaves\(/);
  assert.match(appState, /clearPlanetWaveCatalog/);
  assert.match(appState, /planetWaves: \[\]/);
});
