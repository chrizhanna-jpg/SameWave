/**
 * traceWavePhoto must not setState in subscribers synchronously during render.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");

test("wavePhotoTrace notifies listeners via queueMicrotask", () => {
  const src = readFileSync(path.join(root, "core/wavePhotoTrace.ts"), "utf8");
  assert.match(src, /queueMicrotask/);
  assert.match(src, /notifyListeners/);
  assert.doesNotMatch(
    src,
    /for \(const listener of listeners\) listener\(\);\n\}$/,
  );
});

test("WavesScreen and Match do not call traceWavePhoto during render", () => {
  const waves = readFileSync(path.join(root, "app/(tabs)/waves.tsx"), "utf8");
  assert.match(waves, /useEffect\(\(\) => \{\s*for \(const offer of ripplesReceived\)/);
  assert.doesNotMatch(
    waves,
    /const \[top, bottom\] = orderPairForViewer[\s\S]{0,80}traceWavePhoto/,
  );

  const match = readFileSync(path.join(root, "app/match.tsx"), "utf8");
  assert.match(match, /useEffect\(\(\) => \{\s*if \(!offerId\) return;\s*traceWavePhoto\("match\.inboxTopRender"/);

  const wave = readFileSync(path.join(root, "app/wave/[id].tsx"), "utf8");
  assert.match(wave, /useEffect\(\(\) => \{\s*if \(!wave\) return;\s*traceWavePhoto\("waveScreen\.topMineUri"/);
});
