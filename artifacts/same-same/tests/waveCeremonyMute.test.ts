/**
 * Session mute for Wave pair music — in-memory only.
 */
import assert from "node:assert/strict";
import { test } from "node:test";

import {
  isWaveCeremonyMuted,
  resetWaveCeremonyMuteForTests,
  setWaveCeremonyMuted,
  subscribeWaveCeremonyMuted,
} from "../core/waveCeremonyMute";

test("wave ceremony mute is off by default and session-only", () => {
  resetWaveCeremonyMuteForTests();
  assert.equal(isWaveCeremonyMuted(), false);
  setWaveCeremonyMuted(true);
  assert.equal(isWaveCeremonyMuted(), true);
  setWaveCeremonyMuted(false);
  assert.equal(isWaveCeremonyMuted(), false);
});

test("wave ceremony mute publishes to subscribers", () => {
  resetWaveCeremonyMuteForTests();
  const seen: boolean[] = [];
  const stop = subscribeWaveCeremonyMuted((next) => {
    seen.push(next);
  });
  setWaveCeremonyMuted(true);
  setWaveCeremonyMuted(true); // no-op duplicate
  setWaveCeremonyMuted(false);
  stop();
  assert.deepEqual(seen, [true, false]);
});
