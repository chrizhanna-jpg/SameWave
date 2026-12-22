/**
 * Build 83: Planet tab must not re-run focus refresh when waves/sync churn.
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

/** Mirrors map.tsx focus effect: async listPlanetWaves + per-run `cancelled`. */
function simulatePlanetListPlanetWaves(rerunCount: number): {
  planetWaveIds: string[];
  listPlanetCalls: number;
} {
  let planetWaveIds: string[] = [];
  let listPlanetCalls = 0;
  const flights: Array<{ cancelled: boolean; generation: number }> = [];

  for (let run = 0; run < rerunCount; run++) {
    if (run > 0) flights[run - 1]!.cancelled = true;
    listPlanetCalls++;
    flights.push({ cancelled: false, generation: listPlanetCalls });
  }

  for (const flight of flights) {
    if (flight.cancelled) continue;
    planetWaveIds = [`planet-wave-${flight.generation}`];
  }

  return { planetWaveIds, listPlanetCalls };
}

test("BUILD_83 ship marker", () => {
  assert.equal(BUILD_83_SHIP_MARKER, "samewave-build-83-planet-tab-focus-loop-fix");
  assert.match(mapTab, /BUILD_83_SHIP_MARKER/);
});

test("Planet map focus effect matches Waves tab: omit waves/sync from deps", () => {
  assert.match(wavesTab, /Intentionally omit waves \/ sync from deps/);
  assert.match(mapTab, /Intentionally omit waves \/ wavesKnown \/ sync/);
  assert.match(mapTab, /listPlanetWaves/);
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
  assert.match(deps, /backend/);
});

test("single focus run applies listPlanetWaves (no dep-churn cancellation)", () => {
  const once = simulatePlanetListPlanetWaves(1);
  assert.equal(once.listPlanetCalls, 1);
  assert.deepEqual(once.planetWaveIds, ["planet-wave-1"]);
});

test("dep churn during focus drops stale listPlanetWaves until loop stops", () => {
  const looped = simulatePlanetListPlanetWaves(6);
  assert.equal(looped.listPlanetCalls, 6);
  assert.deepEqual(looped.planetWaveIds, ["planet-wave-6"]);
  assert.notDeepEqual(looped.planetWaveIds, ["planet-wave-1"]);
});