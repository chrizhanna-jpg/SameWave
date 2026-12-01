/**
 * Vanish-on-view: opening / focusing a just-caught Wave must not let a stale
 * listWaves() wipe it from Waves caught.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import type { Wave } from "../core/types";
import {
  LOCAL_WAVE_GRACE_MS,
  PROTECTED_WAVE_KEEP_MS,
  mergeWaves,
} from "../core/waves";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");

const wave = (
  id: string,
  formedAt: string | null,
  mine = `${id}-m`,
  theirs = `${id}-t`,
): Wave => ({
  id,
  formedAt,
  mine: { photoId: mine, uri: `https://cdn/${mine}.jpg`, countryCode: "GB", takenAt: formedAt },
  theirs: {
    photoId: theirs,
    uri: `https://cdn/${theirs}.jpg`,
    countryCode: "FR",
    takenAt: formedAt,
  },
});

test("mergeWaves keeps a viewed Wave when stale listWaves omits it (disappear-on-view)", () => {
  const older = wave("old", "2026-11-01T00:00:00.000Z");
  // formedAt older than grace — without protectIds this would vanish.
  const justCaught = wave("new", "2026-11-29T10:00:00.000Z");
  const now = Date.parse("2026-11-29T10:00:00.000Z") + LOCAL_WAVE_GRACE_MS + 60_000;
  const viewedAt = Date.parse("2026-11-29T10:00:30.000Z");

  const unprotected = mergeWaves([older, justCaught], [older], now);
  assert.deepEqual(unprotected.map((w) => w.id), ["old"]);

  const afterOpen = mergeWaves([older, justCaught], [older], now, {
    protectIds: new Set(["new"]),
    rememberedAtById: new Map([["new", viewedAt]]),
  });
  assert.deepEqual(afterOpen.map((w) => w.id).sort(), ["new", "old"]);
});

test("protected Wave keep window outlasts ordinary grace", () => {
  assert.ok(PROTECTED_WAVE_KEEP_MS > LOCAL_WAVE_GRACE_MS);
  const local = wave("v", "2026-11-20T00:00:00.000Z");
  const now = Date.parse("2026-11-20T00:00:00.000Z") + LOCAL_WAVE_GRACE_MS + 1;
  const remembered = Date.parse("2026-11-20T00:00:00.000Z");
  const kept = mergeWaves([local], [], now, {
    protectIds: new Set(["v"]),
    rememberedAtById: new Map([["v", remembered]]),
  });
  assert.equal(kept.length, 1);
  assert.equal(kept[0]?.id, "v");
});

test("AppState protects seen / revealed / remembered ids on every list merge", () => {
  const src = readFileSync(path.join(root, "state/AppState.tsx"), "utf8");
  assert.match(src, /mergeIncomingWaves/);
  assert.match(src, /protectIds/);
  assert.match(src, /rememberedWaveAtRef/);
  assert.match(src, /seenWaveIds/);
  assert.match(src, /revealedWaveIds/);
  // Opening a Wave stamps remember time (vanish-on-view).
  assert.match(src, /markWaveSeen[\s\S]*stampRememberedWave/);
  assert.match(src, /markWaveRevealed[\s\S]*stampRememberedWave/);
  assert.match(src, /rememberWave[\s\S]*stampRememberedWave/);
  assert.match(src, /respondToOffer[\s\S]*stampRememberedWave/);
});

test("mergeWaves keeps a just-made Wave across empty shorter remote (bottom row vanish)", () => {
  const justCaught = wave("new", "2026-11-29T20:00:00.000Z");
  const now = Date.parse("2026-11-29T20:00:45.000Z");
  const pairKey =
    justCaught.mine.photoId < justCaught.theirs.photoId
      ? `${justCaught.mine.photoId}|${justCaught.theirs.photoId}`
      : `${justCaught.theirs.photoId}|${justCaught.mine.photoId}`;
  const merged = mergeWaves([justCaught], [], now, {
    protectIds: new Set(["new"]),
    rememberedAtById: new Map([["new", now]]),
    protectPairKeys: new Set([pairKey]),
  });
  assert.equal(merged.length, 1);
  assert.equal(merged[0]?.id, "new");
});
