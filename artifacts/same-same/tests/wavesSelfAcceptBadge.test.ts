/**
 * Build 81: self-accepting a received Ripple must not badge the new Wave;
 * remote completion (other phone) still does.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import type { Wave } from "../core/types";
import {
  appendWaveSeenTokens,
  unseenWaves,
  upsertWave,
  waveEligibleForUnreadNotification,
} from "../core/waves";
import { BUILD_81_SHIP_MARKER } from "../core/wavesTabBadge";
import {
  demoWaveAfterAccept,
  resetDemoInboxForTests,
  resolveDemoOffer,
  unopenedCaughtWaveCount,
} from "../core/demoInbox";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");
const demoOn = process.env.EXPO_PUBLIC_DEMO_INBOX === "1";
const BASELINE = "2026-11-01T00:00:00Z";

const wave = (
  id: string,
  startedByMe: boolean | null | undefined,
  formedAt = "2026-12-10T12:00:00.000Z",
): Wave => ({
  id,
  formedAt,
  startedByMe,
  mine: { photoId: `${id}-m`, uri: null, countryCode: "GB", takenAt: formedAt },
  theirs: { photoId: `${id}-t`, uri: null, countryCode: "DE", takenAt: formedAt },
});

test("BUILD_81_SHIP_MARKER string", () => {
  assert.equal(BUILD_81_SHIP_MARKER, "samewave-build-81-no-self-wave-badge");
});

test("waveEligibleForUnreadNotification excludes second-voter self accepts", () => {
  assert.equal(waveEligibleForUnreadNotification({ startedByMe: false }), false);
  assert.equal(waveEligibleForUnreadNotification({ startedByMe: true }), true);
  assert.equal(waveEligibleForUnreadNotification({ startedByMe: null }), true);
  assert.equal(waveEligibleForUnreadNotification({}), true);
});

test("unseenWaves: remote Wave counts, self-accept does not", () => {
  const waves = [
    wave("self", false),
    wave("remote", true),
  ];
  assert.deepEqual(
    unseenWaves(waves, [], BASELINE).map((w) => w.id),
    ["remote"],
  );
});

test("persisted seen tokens + startedByMe false survive refresh-shaped recompute", () => {
  const self = wave("self-pair", false);
  let seen: string[] = [];
  seen = appendWaveSeenTokens(seen, self);
  const afterSync = [{ ...self, id: "echo-remapped-id" }];
  assert.equal(unseenWaves(afterSync, seen, BASELINE).length, 0);
});

test("demo accept: inbox Ripple → Wave does not increase unopened count", () => {
  resetDemoInboxForTests();
  if (!demoOn) return;

  const seen: string[] = [];
  const before = unopenedCaughtWaveCount([], seen, BASELINE);
  resolveDemoOffer("demo-inbox-offer-1", "accepted");
  const formed = demoWaveAfterAccept("demo-inbox-offer-1");
  assert.ok(formed);
  assert.equal(formed.startedByMe, false);
  const live = upsertWave([], formed);
  const after = unopenedCaughtWaveCount(live, seen, BASELINE);
  assert.equal(after, before);
});

test("remote-started mutual still counts when unseen", () => {
  const remote = wave("incoming", true);
  assert.equal(unseenWaves([remote], [], BASELINE).length, 1);
});

test("AppState marks self-accepted Waves seen and sets startedByMe false", () => {
  const app = readFileSync(path.join(root, "state/AppState.tsx"), "utf8");
  assert.match(app, /markSelfAcceptedWaveQuiet/);
  assert.match(app, /startedByMe: false/);
  assert.match(app, /appendWaveSeenTokens/);
});