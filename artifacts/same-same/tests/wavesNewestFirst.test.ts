/**
 * Waves tab strips: newest created item on the LEFT (index 0).
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { buildWavesCaught } from "../core/waveCaught";
import type { Offer, Wave } from "../core/types";
import {
  compareNewestFirst,
  mergeWaves,
  sortNewestFirst,
  sortOffers,
  sortWaves,
} from "../core/waves";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");

function wave(id: string, formedAt: string | null, takenAt?: string | null): Wave {
  return {
    id,
    formedAt,
    mine: {
      photoId: `${id}-m`,
      uri: null,
      countryCode: "GB",
      takenAt: takenAt ?? formedAt,
    },
    theirs: {
      photoId: `${id}-t`,
      uri: null,
      countryCode: "FR",
      takenAt: takenAt ?? formedAt,
    },
  };
}

function offer(id: string, createdAt: string): Offer {
  return {
    id,
    myPhotoId: `${id}-mine`,
    theirPhotoId: `${id}-theirs`,
    createdAt,
  };
}

test("compareNewestFirst puts later timestamps first and nulls last", () => {
  assert.ok(compareNewestFirst({ at: "2026-11-20T00:00:00Z", id: "a" }, { at: "2026-11-19T00:00:00Z", id: "b" }) < 0);
  assert.ok(compareNewestFirst({ at: null, id: "z" }, { at: "2026-11-19T00:00:00Z", id: "b" }) > 0);
  assert.equal(
    compareNewestFirst({ at: "2026-11-20T00:00:00Z", id: "a" }, { at: "2026-11-20T00:00:00Z", id: "b" }),
    -1,
  );
});

test("sortWaves / mergeWaves keep newest formed Wave first with id tiebreak", () => {
  const older = wave("older", "2026-11-01T00:00:00.000Z");
  const newer = wave("newer", "2026-11-20T00:00:00.000Z");
  const undated = wave("undated", null);
  const tieA = wave("tie-a", "2026-11-10T00:00:00.000Z");
  const tieB = wave("tie-b", "2026-11-10T00:00:00.000Z");

  assert.deepEqual(
    sortWaves([older, undated, newer, tieB, tieA]).map((w) => w.id),
    ["newer", "tie-a", "tie-b", "older", "undated"],
  );

  const merged = mergeWaves([older], [newer, older], Date.parse("2026-11-21T00:00:00.000Z"));
  assert.equal(merged[0]?.id, "newer");
  assert.equal(merged[1]?.id, "older");
});

test("sortOffers puts most recently created received Ripple first", () => {
  const sorted = sortOffers([
    offer("live-old", "2026-11-10T00:00:00.000Z"),
    offer("live-new", "2026-11-22T00:00:00.000Z"),
    offer("live-mid", "2026-11-15T00:00:00.000Z"),
  ]);
  assert.deepEqual(
    sorted.map((o) => o.id),
    ["live-new", "live-mid", "live-old"],
  );
});

test("buildWavesCaught orders mutual rows newest-first for the horizontal strip", () => {
  const items = buildWavesCaught({
    waves: [
      wave("w-old", "2026-11-01T12:00:00.000Z"),
      wave("w-new", "2026-11-28T12:00:00.000Z"),
      wave("w-mid", "2026-11-15T12:00:00.000Z"),
    ],
  });
  assert.deepEqual(
    items.map((i) => i.id),
    ["w-new", "w-mid", "w-old"],
  );
});

test("sortNewestFirst is the shared helper used by Waves lists", () => {
  const wavesSrc = readFileSync(path.join(root, "core/waves.ts"), "utf8");
  assert.match(wavesSrc, /export function sortNewestFirst/);
  assert.match(wavesSrc, /export function sortOffers/);
  assert.match(wavesSrc, /sortNewestFirst\(\s*waves/);

  const screen = readFileSync(path.join(root, "app/(tabs)/waves.tsx"), "utf8");
  assert.match(screen, /sortOffers\(/);
  assert.match(screen, /sortWaves\(/);
  // Horizontal strip is a normal ScrollView — not inverted (left = index 0 = newest).
  assert.match(screen, /horizontal/);
  // No FlatList/ScrollView inverted prop (comment may mention the word).
  assert.doesNotMatch(screen, /\binverted=\{/);
  assert.doesNotMatch(screen, /flexDirection:\s*["']row-reverse["']/);

  const app = readFileSync(path.join(root, "state/AppState.tsx"), "utf8");
  assert.match(app, /offers:\s*sortOffers\(offers\)/);
});
