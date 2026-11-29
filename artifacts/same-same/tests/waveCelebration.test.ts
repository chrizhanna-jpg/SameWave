import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");

test("Wave ceremony mounts the calm celebration overlay and light haptic", () => {
  const wave = readFileSync(path.join(root, "app/wave/[id].tsx"), "utf8");
  assert.match(wave, /WaveCelebrationOverlay/);
  assert.match(wave, /Haptics\.impactAsync/);
  assert.match(wave, /ImpactFeedbackStyle\.Light/);
  assert.match(wave, /phase === "splash" \|\| phase === "reveal"/);
  assert.match(wave, /WaveMark/);
  assert.match(wave, /SPLASH_WAVE_MARK_WIDTH/);
  assert.match(wave, /splashWordRow/);
  assert.match(wave, /<WaveMark width=\{SPLASH_WAVE_MARK_WIDTH\} \/>/);
});

test("celebration overlay uses brand blues and respects reduced motion", () => {
  const overlay = readFileSync(path.join(root, "components/WaveCelebrationOverlay.tsx"), "utf8");
  assert.match(overlay, /colors\.softAccent/);
  assert.match(overlay, /colors\.brandBlue/);
  assert.match(overlay, /colors\.waterMid/);
  assert.match(overlay, /if \(!active \|\| reduced\) return null/);
  assert.match(overlay, /PARTICLE_SPECS/);
  assert.match(overlay, /Understated/);
});
