import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const mapTab = readFileSync(path.join(here, "../app/(tabs)/map.tsx"), "utf8");
const worldMap = readFileSync(path.join(here, "../components/WorldMap.tsx"), "utf8");
const geometry = readFileSync(path.join(here, "../core/mapGeometry.ts"), "utf8");

test("Planet tab has My waves / All waves segmented scope and live Wave count", () => {
  assert.match(mapTab, /Planet filter:/);
  assert.match(mapTab, /type WaveScope = "mine" \| "all"/);
  assert.match(mapTab, /label="My waves"/);
  assert.match(mapTab, /label="All waves"/);
  assert.match(mapTab, /const waveCount = mapWaves\.length/);
  assert.match(mapTab, /const countLabel = waveCount === 1 \? "1 Wave" : `\$\{waveCount\} Waves`/);
  assert.match(mapTab, /const countriesLabel = `\$\{countriesReached\} of \$\{TOTAL_COUNTRIES\} countries`/);
  assert.match(mapTab, /\{countLabel\} \{"  \\u00b7  "\} \{countriesLabel\}/);
  assert.match(mapTab, /countFooter/);
  // Slider remains visible even when filtered set is empty.
  assert.doesNotMatch(mapTab, /No Waves yet/);
});

test("All waves can include extra sample/global waves while My waves remains account scoped", () => {
  assert.match(mapTab, /const mineWaves = useMemo/);
  assert.match(mapTab, /const scopedMineWaves = useMemo/);
  assert.match(mapTab, /PREVIEW_DEMO_MY_WAVES/);
  assert.match(mapTab, /PREVIEW_GLOBAL_OTHER_WAVES/);
  assert.match(mapTab, /const allWaves = useMemo/);
  assert.match(mapTab, /scope === "all" \? allWaves : scopedMineWaves/);
  assert.match(mapTab, /useState<WaveScope>\("all"\)/);
  assert.match(mapTab, /refreshPlanetWaves/);
  assert.match(mapTab, /planetWaves/);
  assert.match(mapTab, /selectPlanetAllWaves/);
  assert.match(mapTab, /replacePlanetWaveCatalog/);
});

test("Map thread color distinguishes my Waves vs others", () => {
  assert.match(geometry, /ownedByMe\?: boolean/);
  assert.match(geometry, /ownedByMe: wave\.ownedByMe !== false/);
  assert.match(worldMap, /mineWaveIds\?: readonly string\[\]/);
  assert.match(worldMap, /ownedByMe: mineWaveIdSet\.has\(wave\.id\)/);
  assert.match(worldMap, /stroke=\{line\.ownedByMe \? colors\.waveMineLine : colors\.waveOtherLine\}/);
});

test("Other users' Wave threads render immediately without draw-in", () => {
  assert.match(
    worldMap,
    /draw=\{[\s\S]*line\.ownedByMe[\s\S]*drawingIds\.includes\(line\.waveId\)/,
  );
});

test("Map can zoom out to full-world fit while preserving existing gesture model", () => {
  assert.match(worldMap, /const minScale = useMemo/);
  assert.match(worldMap, /const fitX = box\.width \/ map\.width/);
  assert.match(worldMap, /const fitY = box\.height \/ map\.height/);
  assert.match(worldMap, /return Math\.max\(0\.12, Math\.min\(MIN_SCALE, fitWorld \* 0\.88\)\)/);
  assert.match(worldMap, /\{ minScale, maxScale: MAX_SCALE \}/);
  assert.match(worldMap, /fitWorldView/);
  assert.match(worldMap, /__SAMEWAVE_MAP__/);
  assert.match(worldMap, /setPaint/);
  assert.match(worldMap, /paint\.scale/);

  // Scope changes must not re-frame and undo a user zoom-out.
  assert.match(worldMap, /Do NOT re-frame when My\/All scope changes/);
  assert.match(worldMap, /const key = `\$\{map\.width\}x\$\{map\.height\}`/);
});

test("Map opens on user location (or home), not a wave pin cluster", () => {
  assert.match(worldMap, /fitUserLocationView/);
  assert.match(worldMap, /coordsHere\(\{\s*educate:\s*false\s*\}\)/);
  assert.match(worldMap, /countryFromLocale/);
  assert.match(worldMap, /void fitUserLocationView\(\)/);
  assert.match(worldMap, /Never frames wave pin clusters/);
  // Opening effect must call fitUserLocationView — not fitRegionView (cluster framing).
  const openEffect = worldMap.indexOf("Do NOT re-frame when My/All scope changes");
  assert.ok(openEffect >= 0);
  const openBody = worldMap.slice(openEffect, openEffect + 450);
  assert.match(openBody, /fitUserLocationView/);
  assert.doesNotMatch(openBody, /fitRegionView\(\)/);
});
