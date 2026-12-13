/**
 * Match bottom must never stay opacity-0 forever when expo-image skips onLoad.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  PHOTO_HOLD_REVEAL_MS,
  shouldForceRevealHold,
} from "../core/photoReveal";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");

test("shouldForceRevealHold after ~1.5s when still holding and not revealed", () => {
  assert.equal(PHOTO_HOLD_REVEAL_MS, 1500);
  assert.equal(
    shouldForceRevealHold({
      holding: true,
      revealed: false,
      elapsedMs: 1499,
    }),
    false,
  );
  assert.equal(
    shouldForceRevealHold({
      holding: true,
      revealed: false,
      elapsedMs: 1500,
    }),
    true,
  );
  assert.equal(
    shouldForceRevealHold({
      holding: true,
      revealed: true,
      elapsedMs: 5000,
    }),
    false,
  );
  assert.equal(
    shouldForceRevealHold({
      holding: false,
      revealed: false,
      elapsedMs: 5000,
    }),
    false,
  );
});

test("Photo wires onLoadEnd + hold reveal timeout; Match bottom drops holdUntilLoad", () => {
  const photo = readFileSync(path.join(root, "components/Photo.tsx"), "utf8");
  assert.match(photo, /onLoadEnd=\{beginSharpen\}/);
  assert.match(photo, /PHOTO_HOLD_REVEAL_MS/);
  assert.match(photo, /shouldForceRevealHold/);
  assert.match(photo, /setRevealed\(true\)/);

  const match = readFileSync(path.join(root, "app/match.tsx"), "utf8");
  const start = match.indexOf("<WaveJoin");
  const end = match.indexOf("/>", start);
  const waveJoinCall = match.slice(start, end + 2);
  assert.match(waveJoinCall, /holdUntilLoad:\s*Boolean\(offerId\)/);
  assert.doesNotMatch(waveJoinCall, /holdUntilLoad:\s*true/);
  assert.match(waveJoinCall, /canvas:\s*"dark"/);
  // Bottom still uses blurIn via bottomSideFor — not holdUntilLoad.
  // Steady first candidate also opts into the overlapping preview clock.
  assert.match(match, /blurIn: true/);
  assert.match(match, /blurPreview: true/);
  assert.match(match, /previewCrossfadeMs: MATCH_PREVIEW_CROSSFADE_MS/);
});

test("08edc50 top flash fix and dark canvas remain", () => {
  const match = readFileSync(path.join(root, "app/match.tsx"), "utf8");
  assert.match(match, /resolveInboxTopPhoto/);
  assert.match(match, /canvasColor=\{MATCH_CHROME\}/);
  assert.match(match, /bundledSamplePhotoSource/);
});
