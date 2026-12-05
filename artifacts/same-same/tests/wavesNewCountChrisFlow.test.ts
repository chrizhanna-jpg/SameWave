/**
 * Chris (5 Dec): Make a wave from Ripples → Waves new count stayed 0.
 * Trace: accept upserts Wave → Match opens /wave/[id] without from=waves →
 * mount marked seen + reveal marked seen → newWaves memo empty.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import type { Wave } from "../core/types";
import {
  appendWaveSeenTokens,
  dedupeWavesByPhotoPair,
  markUnopenedWavesSeen,
  upsertWave,
  waveOpenClearsNewBadge,
  withRevealedWaveId,
} from "../core/waves";
import {
  demoWaveAfterAccept,
  mergeDemoInboxWaves,
  resetDemoInboxForTests,
  resolveDemoOffer,
  unopenedCaughtWaveCount,
} from "../core/demoInbox";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");
const demoOn = process.env.EXPO_PUBLIC_DEMO_INBOX === "1";

/** Match → ceremony: reveal persisted, caught-Wave badge not cleared. */
function simulateMatchCeremony(
  revealedIds: string[],
  waveId: string,
): string[] {
  return withRevealedWaveId(revealedIds, waveId);
}

/** Waves caught row open: clears the new badge. */
function simulateOpenFromWavesTab(seenIds: string[], wave: Wave): string[] {
  return appendWaveSeenTokens(seenIds, wave);
}

function makeFromRipple(
  live: Wave[],
  offerId: string,
): { waves: Wave[]; formed: Wave } {
  resolveDemoOffer(offerId, "accepted");
  const formed = demoWaveAfterAccept(offerId);
  assert.ok(formed);
  return { waves: upsertWave(live, formed), formed };
}

function count(waves: Wave[], seen: string[], baseline: string | null): number {
  return unopenedCaughtWaveCount(waves, seen, baseline);
}

test("waveOpenClearsNewBadge is only list origins", () => {
  assert.equal(waveOpenClearsNewBadge("waves"), true);
  assert.equal(waveOpenClearsNewBadge("map"), true);
  assert.equal(waveOpenClearsNewBadge("account"), true);
  assert.equal(waveOpenClearsNewBadge(""), false);
  assert.equal(waveOpenClearsNewBadge(undefined), false);
});

test("Chris steps: two Make-a-wave ceremonies then open all then one more → 1", () => {
  resetDemoInboxForTests();
  if (!demoOn) return;

  let seen: string[] = [];
  let revealed: string[] = [];
  let live: Wave[] = [];
  const baseline = "2026-11-01T00:00:00.000Z";

  // Start from a clean caught list (all pre-existing demo caught marked seen).
  const seeded = dedupeWavesByPhotoPair(mergeDemoInboxWaves(live));
  seen = markUnopenedWavesSeen(seeded, seen, null);
  assert.equal(count(live, seen, baseline), 0);

  // Step 1 — two Ripples → Wave (ceremony without from=waves).
  for (const offerId of ["demo-inbox-offer-1", "demo-inbox-offer-2"]) {
    const { waves, formed } = makeFromRipple(live, offerId);
    live = waves;
    assert.ok(formed.formedAt);
    assert.ok(Date.parse(formed.formedAt!) >= Date.parse(baseline));
    revealed = simulateMatchCeremony(revealed, formed.id);
  }
  assert.equal(count(live, seen, baseline), 2);

  // Step 2 — open every caught Wave from the Waves list.
  for (const wave of dedupeWavesByPhotoPair(mergeDemoInboxWaves(live))) {
    seen = simulateOpenFromWavesTab(seen, wave);
  }
  assert.equal(count(live, seen, baseline), 0);

  // Step 3 — one more Make a wave; ceremony again without list open.
  const { waves, formed } = makeFromRipple(live, "demo-inbox-offer-3");
  live = waves;
  revealed = simulateMatchCeremony(revealed, formed.id);
  assert.equal(count(live, seen, baseline), 1);
});

test("Making Waves Ripple tap → ceremony → Waves tab: no from=waves on ceremony Wave", () => {
  const wavesSrc = readFileSync(path.join(root, "app/(tabs)/waves.tsx"), "utf8");
  const matchSrc = readFileSync(path.join(root, "app/match.tsx"), "utf8");
  const waveScreen = readFileSync(path.join(root, "app/wave/[id].tsx"), "utf8");
  const app = readFileSync(path.join(root, "state/AppState.tsx"), "utf8");

  assert.match(wavesSrc, /openOffer/);
  assert.match(
    wavesSrc,
    /pathname:\s*"\/match"[\s\S]*?from:\s*"waves"[\s\S]*?stage:\s*"wave"/,
  );
  assert.match(matchSrc, /inboxDecision/);
  assert.match(
    matchSrc,
    /router\.replace\(\{\s*pathname:\s*"\/wave\/\[id\]"[\s\S]*?from:\s*""/,
  );
  assert.doesNotMatch(matchSrc, /wave\/\[id\][\s\S]*from:\s*"waves"/);
  assert.match(waveScreen, /waveOpenClearsNewBadge\(fromTab\)/);
  assert.match(waveScreen, /if \(waveOpenClearsNewBadge\(fromTab\)\) \{[\s\S]*?markWaveSeen/);
  assert.doesNotMatch(app, /markWaveRevealed[\s\S]*seenWaveIds:\s*existingForSeen/);
});

test("Chris ceremony only: one Making Waves accept then close → 1 new, badge +1", () => {
  resetDemoInboxForTests();
  if (!demoOn) return;

  let seen: string[] = [];
  let revealed: string[] = [];
  let live: Wave[] = [];
  const baseline = "2026-11-01T00:00:00.000Z";

  const seeded = dedupeWavesByPhotoPair(mergeDemoInboxWaves(live));
  seen = markUnopenedWavesSeen(seeded, seen, null);
  assert.equal(count(live, seen, baseline), 0);

  const { waves, formed } = makeFromRipple(live, "demo-inbox-offer-1");
  live = waves;
  revealed = simulateMatchCeremony(revealed, formed.id);
  assert.equal(count(live, seen, baseline), 1);
  assert.equal(revealed.includes(formed.id), true);
  assert.equal(seen.includes(formed.id), false);
});

test("markWaveRevealed no longer writes seenWaveIds (wave screen + AppState)", () => {
  const app = readFileSync(path.join(root, "state/AppState.tsx"), "utf8");
  const waveScreen = readFileSync(path.join(root, "app/wave/[id].tsx"), "utf8");
  assert.doesNotMatch(app, /markWaveRevealed[\s\S]*seenWaveIds:\s*existingForSeen/);
  assert.match(waveScreen, /waveOpenClearsNewBadge\(fromTab\)/);
  assert.match(waveScreen, /markWaveSeen\(wave\.id\)/);
});