/**
 * Build 83: Planet tab must not re-run focus refresh when waves/sync churn.
 * Build 93: AppState owns listPlanetWaves so leaving Planet does not cancel it.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { BUILD_83_SHIP_MARKER } from "../core/planetTabFocus";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");
const mapTab = readFileSync(path.join(root, "app/(tabs)/map.tsx"), "utf8");
const wavesTab = readFileSync(path.join(root, "app/(tabs)/waves.tsx"), "utf8");
const appState = readFileSync(path.join(root, "state/AppState.tsx"), "utf8");

test("BUILD_83 ship marker", () => {
  assert.equal(BUILD_83_SHIP_MARKER, "samewave-build-83-planet-tab-focus-loop-fix");
  assert.match(mapTab, /BUILD_83_SHIP_MARKER/);
});

test("Planet map focus effect matches Waves tab: omit waves/sync from deps", () => {
  assert.match(wavesTab, /Intentionally omit waves \/ sync from deps/);
  assert.match(mapTab, /Intentionally omit waves \/ wavesKnown \/ sync/);
  assert.match(mapTab, /refreshPlanetWaves/);
  assert.match(appState, /listPlanetWaves/);
  assert.match(mapTab, /syncNow\(\{\s*force:\s*true\s*\}\)/);
  const focusBlock = mapTab.slice(
    mapTab.indexOf("useFocusEffect("),
    mapTab.indexOf("const confirmPlanetCountry"),
  );
  const depMatch = focusBlock.match(
    /eslint-disable-next-line react-hooks\/exhaustive-deps[^\n]*\n\s*\},\s*\[([^\]]+)\]\s*\)/,
  );
  assert.ok(depMatch, "Planet focus effect must declare dependency array after exhaustive-deps comment");
  const deps = depMatch![1]!;
  assert.doesNotMatch(deps, /\bwaves\b/);
  assert.doesNotMatch(deps, /\bwavesKnown\b/);
  assert.doesNotMatch(deps, /\bsync\b/);
  assert.match(deps, /syncNow/);
  assert.match(deps, /refreshPlanetWaves/);
});

test("Planet focus does not cancel AppState listPlanetWaves on blur", () => {
  const focusBlock = mapTab.slice(
    mapTab.indexOf("useFocusEffect("),
    mapTab.indexOf("const confirmPlanetCountry"),
  );
  assert.doesNotMatch(focusBlock, /cancelled/);
  assert.match(focusBlock, /leaving Planet must not cancel the fetch/);
  assert.match(appState, /planetWavesInFlight/);
});
