/**
 * Waves tab strips: newest on the FAR LEFT → oldest on the FAR RIGHT.
 * Horizontal ScrollView is not inverted; children[0] is leftmost.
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
  sortOffers,
  sortWaves,
  upsertWave,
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
      takenAt: takenAt === undefined ? formedAt : takenAt,
    },
    theirs: {
      photoId: `${id}-t`,
      uri: null,
      countryCode: "FR",
      takenAt: takenAt === undefined ? formedAt : takenAt,
    },
  };
}

function offer(id: string, createdAt: string | null): Offer {
  return {
    id,
    myPhotoId: `${id}-mine`,
    theirPhotoId: `${id}-theirs`,
    createdAt: createdAt ?? "",
  };
}

test("compareNewestFirst: later first; missing timestamp is newest (leftmost)", () => {
  assert.ok(
    compareNewestFirst(
      { at: "2026-11-20T00:00:00Z", id: "a" },
      { at: "2026-11-19T00:00:00Z", id: "b" },
    ) < 0,
  );
  // Just-made / optimistic row with no stamp sorts LEFT of dated rows.
  assert.ok(
    compareNewestFirst({ at: null, id: "just" }, { at: "2026-11-19T00:00:00Z", id: "b" }) < 0,
  );
  assert.equal(
    compareNewestFirst(
      { at: "2026-11-20T00:00:00Z", id: "a" },
      { at: "2026-11-20T00:00:00Z", id: "b" },
    ),
    -1,
  );
});

test("full order: newest left → mid → oldest right; undated just-made is leftmost", () => {
  const older = wave("older", "2026-11-01T00:00:00.000Z");
  const mid = wave("mid", "2026-11-15T00:00:00.000Z");
  const newer = wave("newer", "2026-11-20T00:00:00.000Z");
  const justMade = wave("just-made", null, null);

  assert.deepEqual(
    sortWaves([older, justMade, newer, mid]).map((w) => w.id),
    ["just-made", "newer", "mid", "older"],
  );

  const remembered = new Map<string, number>([
    ["remembered-only", Date.parse("2026-11-30T20:00:00.000Z")],
  ]);
  const rememberedWave = wave("remembered-only", null, null);
  assert.deepEqual(
    sortWaves([older, rememberedWave, mid], remembered).map((w) => w.id),
    ["remembered-only", "mid", "older"],
  );

  // Remember-time beats old photo takenAt (just-made Wave must stay leftmost).
  const oldCapture = wave("old-capture", null, "2020-01-01T00:00:00.000Z");
  const rememberedFresh = new Map<string, number>([
    ["old-capture", Date.parse("2026-11-30T22:00:00.000Z")],
  ]);
  assert.deepEqual(
    sortWaves([older, oldCapture, mid], rememberedFresh).map((w) => w.id),
    ["old-capture", "mid", "older"],
  );
  // Without remember-time, takenAt is last-resort only (old capture → right).
  assert.deepEqual(
    sortWaves([older, oldCapture, mid]).map((w) => w.id),
    ["mid", "older", "old-capture"],
  );

  const merged = mergeWaves(
    [older],
    [newer, older],
    Date.parse("2026-11-21T00:00:00.000Z"),
  );
  assert.deepEqual(
    merged.map((w) => w.id),
    ["newer", "older"],
  );

  // upsert of a null-formedAt wave lands leftmost among dated locals.
  const afterUpsert = upsertWave([older, mid], justMade);
  assert.deepEqual(
    afterUpsert.map((w) => w.id),
    ["just-made", "mid", "older"],
  );
});

test("sortOffers full order newest left → oldest right", () => {
  assert.deepEqual(
    sortOffers([
      offer("live-old", "2026-11-10T00:00:00.000Z"),
      offer("live-new", "2026-11-22T00:00:00.000Z"),
      offer("live-mid", "2026-11-15T00:00:00.000Z"),
    ]).map((o) => o.id),
    ["live-new", "live-mid", "live-old"],
  );
});

test("buildWavesCaught preserves newest-first caller order for the horizontal strip", () => {
  const ordered = sortWaves([
    wave("w-old", "2026-11-01T12:00:00.000Z"),
    wave("w-new", "2026-11-28T12:00:00.000Z"),
    wave("w-mid", "2026-11-15T12:00:00.000Z"),
  ]);
  const items = buildWavesCaught({ waves: ordered });
  assert.deepEqual(
    items.map((i) => i.id),
    ["w-new", "w-mid", "w-old"],
  );
});

test("Waves strips use sort helpers and PairRow is not inverted", () => {
  const wavesSrc = readFileSync(path.join(root, "core/waves.ts"), "utf8");
  assert.match(wavesSrc, /Missing timestamps count as newest/);
  assert.match(wavesSrc, /laterTimestamp/);
  assert.match(wavesSrc, /Remember-time must beat takenAt/);

  const screen = readFileSync(path.join(root, "app/(tabs)/waves.tsx"), "utf8");
  assert.match(screen, /sortOffers\(/);
  // Do not re-sort Waves caught without remember-times (AppState already sorted).
  assert.doesNotMatch(screen, /import \{[^}]*\bsortWaves\b/);
  assert.doesNotMatch(screen, /\bsortWaves\s*\(/);
  assert.match(screen, /scrollAnchor/);
  assert.match(screen, /snapNewestLeft/);
  assert.match(screen, /scrollTo\(\{\s*x:\s*0/);
  assert.match(screen, /horizontal/);
  assert.doesNotMatch(screen, /\binverted=\{/);
  assert.doesNotMatch(screen, /flexDirection:\s*["']row-reverse["']/);

  const caught = readFileSync(path.join(root, "core/waveCaught.ts"), "utf8");
  assert.match(caught, /Preserve caller order/);
  assert.doesNotMatch(caught, /sortNewestFirst\(items/);
});
