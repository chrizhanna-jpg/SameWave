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
import { isoOrNull, waveFromCard } from "../backend/http";
import {
  compareNewestFirst,
  earlierTimestamp,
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

  // Remember-time only fills missing formedAt (just-made before sync).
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

  // laterTimestamp keeps catch-now; earlierTimestamp is still used elsewhere.
  assert.equal(
    earlierTimestamp("2026-11-20T00:00:00.000Z", "2026-11-30T23:00:00.000Z"),
    "2026-11-20T00:00:00.000Z",
  );
  // Optimistic catch-now must win over a stale remote formedAt (createdAt fallback).
  const withClientNow = upsertWave(
    [wave("caught", "2026-11-20T12:00:00.000Z")],
    wave("caught", "2026-11-30T23:59:00.000Z"),
  );
  assert.equal(withClientNow[0]!.formedAt, "2026-11-30T23:59:00.000Z");

  const merged = mergeWaves(
    [older],
    [newer, older],
    Date.parse("2026-11-21T00:00:00.000Z"),
  );
  assert.deepEqual(
    merged.map((w) => w.id),
    ["newer", "older"],
  );

  // Real bug Chris hit: accept stamps now, then /echoes/mine maps mutualAt??createdAt
  // to an old offer time — merge must not bury the just-caught Wave.
  const catchNow = "2026-12-01T20:25:00.000Z";
  const afterAccept = upsertWave([older, mid], wave("echo-1", catchNow, null));
  assert.deepEqual(
    afterAccept.map((w) => w.id),
    ["echo-1", "mid", "older"],
  );
  const afterMine = mergeWaves(
    afterAccept,
    [
      wave("echo-1", "2026-11-10T00:00:00.000Z", "2020-01-01T00:00:00.000Z"),
      older,
      mid,
    ],
    Date.parse(catchNow),
    {
      protectIds: new Set(["echo-1"]),
      rememberedAtById: new Map([["echo-1", Date.parse(catchNow)]]),
    },
  );
  assert.equal(afterMine[0]!.id, "echo-1");
  assert.equal(afterMine[0]!.formedAt, catchNow);
  assert.deepEqual(
    afterMine.map((w) => w.id),
    ["echo-1", "mid", "older"],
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
  assert.match(wavesSrc, /laterTimestamp\(wave\.formedAt, prior/);
  assert.match(wavesSrc, /when the Wave was caught\/formed/);
  assert.match(wavesSrc, /buried just-caught Waves/);

  const screen = readFileSync(path.join(root, "app/(tabs)/waves.tsx"), "utf8");
  assert.match(screen, /sortOffers\(/);
  assert.match(screen, /\bsortWaves\s*\(/);
  assert.match(screen, /\[waves-caught-order\]/);
  assert.match(screen, /scrollAnchor/);
  assert.match(screen, /snapNewestLeft/);
  assert.match(screen, /lastSnappedAnchorRef/);
  assert.match(screen, /pendingSnapRef/);
  assert.match(screen, /forceSnapToken/);
  assert.match(screen, /caughtSnapToken/);
  // Must not snap on every content-size / layout refresh (Chris scroll flick).
  assert.doesNotMatch(
    screen,
    /onContentSizeChange=\{\(w\) => \{\s*contentW\.current = w;\s*snapNewestLeft\(\)/,
  );
  assert.match(screen, /horizontal/);
  assert.doesNotMatch(screen, /\binverted=\{/);
  assert.doesNotMatch(screen, /flexDirection:\s*["']row-reverse["']/);

  const caught = readFileSync(path.join(root, "core/waveCaught.ts"), "utf8");
  assert.match(caught, /Preserve caller order/);
  assert.doesNotMatch(caught, /sortNewestFirst\(items/);

  const app = readFileSync(path.join(root, "state/AppState.tsx"), "utf8");
  assert.match(app, /Catch time must be now/);
  assert.match(app, /pin a catch-now Wave on the far left/);
  assert.match(app, /formedAt: new Date\(\)\.toISOString\(\)/);

  const sampleOffers = readFileSync(path.join(root, "core/sampleOffers.ts"), "utf8");
  assert.match(sampleOffers, /Catch time = now so Waves caught inserts far left/);
});

test("just-caught Wave with old photo dates still sorts leftmost", () => {
  const older = wave("older", "2026-11-01T00:00:00.000Z");
  const mid = wave("mid", "2026-11-15T00:00:00.000Z");
  const justCaught = wave(
    "just-caught",
    "2026-12-01T18:45:00.000Z",
    "2020-01-01T00:00:00.000Z",
  );
  assert.deepEqual(
    sortWaves([older, justCaught, mid]).map((w) => w.id),
    ["just-caught", "mid", "older"],
  );
  assert.deepEqual(
    buildWavesCaught({
      waves: sortWaves([older, justCaught, mid]),
    }).map((i) => i.id),
    ["just-caught", "mid", "older"],
  );
});

test("echoes/mine mutualAt maps to formedAt and sorts newest-caught left", () => {
  const card = (id: string, mutualAt: string, createdAt: string) => ({
    id,
    mutualAt,
    createdAt,
    mine: {
      id: `${id}-m`,
      uri: `/api/photos/${id}-m/image`,
      countryCode: "GB",
      capturedAt: "2020-01-01T00:00:00.000Z",
      createdAt: "2020-01-01T00:00:00.000Z",
    },
    theirs: {
      id: `${id}-t`,
      uri: `/api/photos/${id}-t/image`,
      countryCode: "FR",
      capturedAt: "2020-06-01T00:00:00.000Z",
      createdAt: "2020-06-01T00:00:00.000Z",
    },
  });
  const waves = [
    waveFromCard(card("old", "2026-11-01T10:00:00.000Z", "2026-11-01T09:00:00.000Z")),
    waveFromCard(card("new", "2026-11-28T10:00:00.000Z", "2026-11-28T09:00:00.000Z")),
    waveFromCard(card("mid", "2026-11-15T10:00:00.000Z", "2026-11-15T09:00:00.000Z")),
  ].filter((w): w is NonNullable<typeof w> => w != null);

  assert.deepEqual(
    waves.map((w) => w.formedAt),
    [
      "2026-11-01T10:00:00.000Z",
      "2026-11-28T10:00:00.000Z",
      "2026-11-15T10:00:00.000Z",
    ],
  );
  // Old photo capture times must not reorder — formedAt/mutualAt wins.
  assert.deepEqual(
    sortWaves(waves).map((w) => w.id),
    ["new", "mid", "old"],
  );
  assert.deepEqual(
    buildWavesCaught({ waves: sortWaves(waves) }).map((i) => i.id),
    ["new", "mid", "old"],
  );
});

test("same-minute Waves order by full ms timestamp; equal ms uses id tiebreak", () => {
  // Postgres timestamp(6) without zone — client keeps millisecond precision.
  assert.equal(
    isoOrNull("2026-11-28 10:00:00.123456"),
    "2026-11-28T10:00:00.123Z",
  );
  assert.equal(
    isoOrNull(new Date("2026-11-28T10:00:00.987Z")),
    "2026-11-28T10:00:00.987Z",
  );

  const a = wave("a", "2026-11-28T10:00:00.100Z");
  const b = wave("b", "2026-11-28T10:00:00.900Z");
  const c = wave("c", "2026-11-28T10:00:00.900Z");
  assert.deepEqual(
    sortWaves([a, c, b]).map((w) => w.id),
    ["b", "c", "a"],
  );
  // Identical ms → lexicographic id (deterministic).
  assert.ok(
    compareNewestFirst(
      { at: "2026-11-28T10:00:00.900Z", id: "b" },
      { at: "2026-11-28T10:00:00.900Z", id: "c" },
    ) < 0,
  );
});
