import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  ceremonyVibeIdForSide,
  shouldPlayRippleReceiveCue,
  shouldPlayWaveCeremonyAudio,
} from "../core/receiverCeremonyAudio";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");

test("Wave ceremony audio plays on first claim and after reduce-motion visual skip", () => {
  assert.equal(
    shouldPlayWaveCeremonyAudio({
      motionReady: true,
      ceremonyClaimed: false,
      reducedSkipVisuals: false,
    }),
    true,
  );
  assert.equal(
    shouldPlayWaveCeremonyAudio({
      motionReady: true,
      ceremonyClaimed: true,
      reducedSkipVisuals: true,
    }),
    true,
  );
  assert.equal(
    shouldPlayWaveCeremonyAudio({
      motionReady: true,
      ceremonyClaimed: true,
      reducedSkipVisuals: false,
    }),
    false,
  );
  assert.equal(
    shouldPlayWaveCeremonyAudio({
      motionReady: false,
      ceremonyClaimed: false,
      reducedSkipVisuals: true,
    }),
    false,
  );
});

test("Ripple receive cue plays once per offerId (reopen of same card skipped)", () => {
  assert.equal(
    shouldPlayRippleReceiveCue({
      offerId: "offer-1",
      alreadyPlayedForOfferId: null,
    }),
    true,
  );
  assert.equal(
    shouldPlayRippleReceiveCue({
      offerId: "offer-1",
      alreadyPlayedForOfferId: "offer-1",
    }),
    false,
  );
  assert.equal(
    shouldPlayRippleReceiveCue({
      offerId: "offer-2",
      alreadyPlayedForOfferId: "offer-1",
    }),
    true,
  );
  assert.equal(
    shouldPlayRippleReceiveCue({
      offerId: "",
      alreadyPlayedForOfferId: null,
    }),
    false,
  );
});

test("ceremony vibe falls back to Wave emotion while detail is loading", () => {
  assert.equal(
    ceremonyVibeIdForSide({
      detailVibe: "joy",
      waveEmotion: "lonely",
    }),
    "joy",
  );
  assert.equal(
    ceremonyVibeIdForSide({
      detailVibe: null,
      waveEmotion: "weird",
    }),
    "weird",
  );
  assert.equal(
    ceremonyVibeIdForSide({
      detailVibe: "  ",
      waveEmotion: null,
    }),
    null,
  );
});

test("Wave screen plays swoosh + songs under reduce-motion and uses emotion fallback", () => {
  const wave = readFileSync(path.join(root, "app/wave/[id].tsx"), "utf8");
  assert.match(wave, /shouldPlayWaveCeremonyAudio/);
  assert.match(wave, /startCeremonyFeelingSongs/);
  assert.match(wave, /ceremonyVibeIdForSide/);
  assert.match(wave, /reducedSkipVisuals:\s*true/);
  assert.match(wave, /swooshFor\.current = wave\.id/);
  assert.match(wave, /void playWaveSwoosh\(\)/);
  // Detail-late path still starts songs for the receiver.
  assert.match(wave, /if \(!wave \|\| !detail\) return;/);
  assert.match(wave, /startCeremonyFeelingSongs\(wave\)/);
});

test("Match inbox plays receive cue when opening a received Ripple", () => {
  const match = readFileSync(path.join(root, "app/match.tsx"), "utf8");
  assert.match(match, /shouldPlayRippleReceiveCue/);
  assert.match(match, /receiveCueFor/);
  assert.match(match, /void playRipple\(\)/);
  assert.match(match, /inboxDecision/);
});

test("SoundRecorder restores playsInSilentMode so receivers keep hearing cues", () => {
  const recorder = readFileSync(
    path.join(root, "components/SoundRecorder.tsx"),
    "utf8",
  );
  assert.match(
    recorder,
    /allowsRecording:\s*false,\s*playsInSilentMode:\s*true/,
  );
  assert.doesNotMatch(
    recorder,
    /allowsRecording:\s*false,\s*playsInSilentMode:\s*false/,
  );
});
