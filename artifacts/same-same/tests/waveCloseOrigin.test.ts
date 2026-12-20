/**
 * Wave SoftIconDisc X returns to the tab that opened it (map stays map).
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");

test("map and waves pass from= when opening Wave detail", () => {
  const map = readFileSync(path.join(root, "app/(tabs)/map.tsx"), "utf8");
  assert.match(map, /from:\s*"map"/);
  const waves = readFileSync(path.join(root, "app/(tabs)/waves.tsx"), "utf8");
  assert.match(waves, /from:\s*"waves"/);
});

test("Wave close prefers router.back then from=map / waves", () => {
  const wave = readFileSync(path.join(root, "app/wave/[id].tsx"), "utf8");
  assert.match(wave, /closeToOrigin/);
  assert.match(wave, /canGoBack/);
  assert.match(wave, /router\.back\(\)/);
  assert.match(wave, /waveOpenedFromInboxAccept\(fromTab\)/);
  assert.match(wave, /fromTab === "map"/);
  assert.match(wave, /replace\("\/\(tabs\)\/map"\)/);
  assert.match(wave, /replace\("\/\(tabs\)\/waves"\)/);
  assert.doesNotMatch(wave, /const closeToWaves/);
  // SoftIconDisc close uses closeToOrigin (not a hard-coded Waves replace).
  assert.match(wave, /onPress=\{closeToOrigin\}/);
  // Closing must stop feeling-song / recording playback before navigating.
  assert.match(wave, /haltCeremonyAudio\(\)/);
});
