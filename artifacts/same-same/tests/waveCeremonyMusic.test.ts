/**
 * Ceremony feeling songs: top photo first, then the other; no overlap.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  ceremonyAutoplayClips,
  ceremonyClipOrder,
  nextCeremonyClipIndex,
} from "../core/waveCeremonyMusic";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");

test("ceremonyClipOrder puts the top side first", () => {
  assert.deepEqual(ceremonyClipOrder("mine"), ["mine", "theirs"]);
  assert.deepEqual(ceremonyClipOrder("theirs"), ["theirs", "mine"]);
});

test("ceremonyAutoplayClips skips missing clips and keeps order", () => {
  const both = ceremonyAutoplayClips({
    topSide: "mine",
    mine: 1,
    theirs: 2,
  });
  assert.deepEqual(
    both.map((c) => c.side),
    ["mine", "theirs"],
  );

  const onlyTheirs = ceremonyAutoplayClips({
    topSide: "mine",
    mine: null,
    theirs: 2,
  });
  assert.deepEqual(
    onlyTheirs.map((c) => c.side),
    ["theirs"],
  );

  const onlyMine = ceremonyAutoplayClips({
    topSide: "mine",
    mine: 1,
    theirs: null,
  });
  assert.deepEqual(
    onlyMine.map((c) => c.side),
    ["mine"],
  );

  assert.deepEqual(
    ceremonyAutoplayClips({ topSide: "mine", mine: null, theirs: null }),
    [],
  );
});

test("nextCeremonyClipIndex advances then ends (song one → song two, no overlap)", () => {
  const clips = ceremonyAutoplayClips({
    topSide: "mine",
    mine: 1,
    theirs: 2,
  });
  assert.equal(nextCeremonyClipIndex(clips, 0), 1);
  assert.equal(nextCeremonyClipIndex(clips, 1), null);
  assert.equal(nextCeremonyClipIndex(clips, -1), 0);
});

test("Wave screen chains ceremony autoplay and gates manual Discover play", () => {
  const src = readFileSync(path.join(root, "app/wave/[id].tsx"), "utf8");
  assert.match(src, /ceremonyAutoplayClips/);
  assert.match(src, /nextCeremonyClipIndex/);
  assert.match(src, /manualClipOverrideRef/);
  assert.match(src, /CEREMONY_TOP_SIDE/);
  // Must not stop after the first clip only (old single-play break).
  assert.doesNotMatch(
    src,
    /for \(const side of order\) \{[\s\S]*?void playClip\([\s\S]*?break;/,
  );
  // Manual play sets override so autoplay cannot fight.
  assert.match(src, /manualClipOverrideRef\.current\s*=\s*true/);
});

test("playClip remains single-active (starting another stops the first)", () => {
  const sound = readFileSync(path.join(root, "device/sound.ts"), "utf8");
  assert.match(sound, /releaseClip\(true\)/);
  const playClip = sound.slice(sound.indexOf("export async function playClip"));
  assert.match(playClip, /releaseClip\(true\)/);
});

test("Wave pair music stops immediately on close, blur, and unmount", () => {
  const src = readFileSync(path.join(root, "app/wave/[id].tsx"), "utf8");
  assert.match(src, /haltCeremonyAudio/);
  assert.match(src, /useFocusEffect/);
  assert.match(src, /stopClip\(\)/);
  // Close and focus-blur must halt — not a lingering fade.
  assert.match(src, /closeToOrigin[\s\S]*?haltCeremonyAudio\(\)/);
  assert.match(src, /useFocusEffect\(\s*useCallback\(\(\) => \{\s*return \(\) => \{\s*haltCeremonyAudio\(\);/);
  assert.doesNotMatch(src, /fadeStopClip/);
  // Splash / launch swell stays on its own player — do not stopWaveSwoosh here.
  assert.doesNotMatch(src, /stopWaveSwoosh/);
});

test("Wave chrome mute mirrors close SoftIconDisc and uses session mute state", () => {
  const src = readFileSync(path.join(root, "app/wave/[id].tsx"), "utf8");
  assert.match(src, /toggleMusicMute/);
  assert.match(src, /accessibilityLabel=\{musicMuted \? "Unmute music" : "Mute music"\}/);
  assert.match(src, /speakerMuted/);
  assert.match(src, /setWaveCeremonyMuted/);
  assert.match(src, /setClipMuted/);
  assert.match(src, /justifyContent:\s*"space-between"/);
  // Mute must not stop the splash swoosh path.
  assert.match(src, /void playWaveSwoosh\(\)/);
  assert.doesNotMatch(src, /AsyncStorage/);

  const mute = readFileSync(path.join(root, "core/waveCeremonyMute.ts"), "utf8");
  assert.match(mute, /Session-only/);
  assert.match(mute, /not AsyncStorage/);
  assert.doesNotMatch(mute, /from "@react-native-async-storage/);

  const sound = readFileSync(path.join(root, "device/sound.ts"), "utf8");
  assert.match(sound, /export function setClipMuted/);
  assert.match(sound, /isWaveCeremonyMuted/);

  const icon = readFileSync(path.join(root, "components/Icon.tsx"), "utf8");
  assert.match(icon, /"speaker"/);
  assert.match(icon, /"speakerMuted"/);
});
