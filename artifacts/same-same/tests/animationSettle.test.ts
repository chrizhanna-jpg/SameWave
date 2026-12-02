import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  shouldDeferWaveCeremony,
  shouldForceWaveCeremonyDone,
} from "../core/animationSettle";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");

test("defer Wave ceremony until motion preference is ready", () => {
  assert.equal(shouldDeferWaveCeremony({ motionReady: false }), true);
  assert.equal(shouldDeferWaveCeremony({ motionReady: true }), false);
});

test("force Wave done under reduce-motion for every blurred phase (incl. reopen)", () => {
  for (const phase of ["pulse", "build", "splash", "reveal"] as const) {
    assert.equal(
      shouldForceWaveCeremonyDone({
        motionReady: true,
        reduced: true,
        phase,
      }),
      true,
      phase,
    );
  }
  assert.equal(
    shouldForceWaveCeremonyDone({
      motionReady: true,
      reduced: true,
      phase: "done",
    }),
    false,
  );
  assert.equal(
    shouldForceWaveCeremonyDone({
      motionReady: true,
      reduced: false,
      phase: "splash",
    }),
    false,
  );
  assert.equal(
    shouldForceWaveCeremonyDone({
      motionReady: false,
      reduced: true,
      phase: "splash",
    }),
    false,
  );
});

test("motion preference exposes ready gate (no false→true ceremony race)", () => {
  const motion = readFileSync(path.join(root, "device/motion.ts"), "utf8");
  assert.match(motion, /useMotionPreference/);
  assert.match(motion, /ready:\s*reduced !== null/);
  assert.match(motion, /isReduceMotionEnabled/);
});

test("Wave screen waits for motion ready and finishes under reduce-motion even after ceremonyFor", () => {
  const wave = readFileSync(path.join(root, "app/wave/[id].tsx"), "utf8");
  assert.match(wave, /useMotionPreference/);
  assert.match(wave, /shouldDeferWaveCeremony/);
  assert.match(wave, /startAnimatedWithSettle/);
  // Late reduce-motion / reopen must call finish even when ceremonyFor is set.
  assert.match(wave, /if \(reduced\) \{/);
  assert.match(wave, /ceremonyFor\.current = wave\.id/);
  assert.match(wave, /finish\(\)/);
  // Receiver audio must still play when visuals skip under reduce-motion.
  assert.match(wave, /shouldPlayWaveCeremonyAudio|playWaveSwoosh/);
});

test("Match Pass morph and RippleRings settle without requiring finished=true", () => {
  const match = readFileSync(path.join(root, "app/match.tsx"), "utf8");
  assert.match(match, /startAnimatedWithSettle/);
  assert.doesNotMatch(
    match,
    /passOutgoingOpacity[\s\S]{0,200}\.start\(\(\{\s*finished\s*\}\)\s*=>\s*\{\s*if\s*\(\s*finished\s*\)\s*finishPassMorph/,
  );

  const rings = readFileSync(path.join(root, "components/RippleRings.tsx"), "utf8");
  assert.match(rings, /settleDone/);
  assert.match(rings, /all\.stop\(\);\s*settleDone\(\)/);

  const photo = readFileSync(path.join(root, "components/Photo.tsx"), "utf8");
  assert.match(photo, /useMotionPreference/);
  assert.match(photo, /motionPref\.reduced/);
});

test("hideChrome and Discover panel settle end values without finished gate", () => {
  const wave = readFileSync(path.join(root, "app/wave/[id].tsx"), "utf8");
  assert.match(wave, /hideChrome[\s\S]*startAnimatedWithSettle/);
  assert.match(wave, /panel\.setValue\(details \? 1 : 0\)/);
});
