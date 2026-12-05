/**
 * Waves tab strips: newest on the FAR LEFT → oldest on the FAR RIGHT.
 * Horizontal ScrollView is not inverted; children[0] is leftmost.
 * Catch time = server mutualAt/createdAt — never client remember/"now" for old Waves.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { buildWavesCaught } from "../core/waveCaught";
import { mergeDemoInboxWaves, resetDemoInboxForTests } from "../core/demoInbox";
import type { Offer, Wave } from "../core/types";
import { isoOrNull, waveFromCard } from "../backend/http";
import {
  compareNewestFirst,
  earlierTimestamp,
  mergeWaves,
  preferServerCatchTime,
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

test("compareNewestFirst: later first; missing timestamp is oldest (rightmost)", () => {
  assert.ok(
    compareNewestFirst(
      { at: "2026-11-20T00:00:00Z", id: "a" },
      { at: "2026-11-19T00:00:00Z", id: "b" },
    ) < 0,
  );
  // Undated / legacy null sorts RIGHT of dated rows (never pins left).
  assert.ok(
    compareNewestFirst({ at: null, id: "undated" }, { at: "2026-11-19T00:00:00Z", id: "b" }) > 0,
  );
  assert.equal(
    compareNewestFirst(
      { at: "2026-11-20T00:00:00Z", id: "a" },
      { at: "2026-11-20T00:00:00Z", id: "b" },
    ),
    -1,
  );
});

test("full order: newest left → mid → oldest right; undated is rightmost", () => {
  const older = wave("older", "2026-11-01T00:00:00.000Z");
  const mid = wave("mid", "2026-11-15T00:00:00.000Z");
  const newer = wave("newer", "2026-11-20T00:00:00.000Z");
  const undated = wave("undated", null, null);

  assert.deepEqual(
    sortWaves([older, undated, newer, mid]).map((w) => w.id),
    ["newer", "mid", "older", "undated"],
  );

  // Remember-time must NOT reorder the strip (opening an old Wave used to).
  const remembered = new Map<string, number>([
    ["undated", Date.parse("2026-11-30T20:00:00.000Z")],
  ]);
  assert.deepEqual(
    sortWaves([older, undated, mid], remembered).map((w) => w.id),
    ["mid", "older", "undated"],
  );

  const oldCapture = wave("old-capture", null, "2020-01-01T00:00:00.000Z");
  assert.deepEqual(
    sortWaves([older, oldCapture, mid]).map((w) => w.id),
    ["mid", "older", "old-capture"],
  );

  assert.equal(
    earlierTimestamp("2026-11-20T00:00:00.000Z", "2026-11-30T23:00:00.000Z"),
    "2026-11-20T00:00:00.000Z",
  );
  assert.equal(
    preferServerCatchTime("2026-11-20T12:00:00.000Z", "2026-11-30T23:59:00.000Z"),
    "2026-11-20T12:00:00.000Z",
  );

  // Corrupted local "now" loses to server catch time on upsert/merge.
  const repaired = upsertWave(
    [wave("caught", "2026-11-30T23:59:00.000Z")],
    wave("caught", "2026-11-20T12:00:00.000Z"),
  );
  assert.equal(repaired[0]!.formedAt, "2026-11-20T12:00:00.000Z");

  const merged = mergeWaves(
    [older],
    [newer, older],
    Date.parse("2026-11-21T00:00:00.000Z"),
  );
  assert.deepEqual(
    merged.map((w) => w.id),
    ["newer", "older"],
  );

  // Optimistic catch-now stays left; server mutualAt (slightly earlier) still left.
  const catchNow = "2026-12-01T20:25:00.000Z";
  const afterAccept = upsertWave([older, mid], wave("echo-1", catchNow, null));
  assert.deepEqual(
    afterAccept.map((w) => w.id),
    ["echo-1", "mid", "older"],
  );
  const afterMine = mergeWaves(
    afterAccept,
    [wave("echo-1", "2026-12-01T20:24:59.800Z"), older, mid],
    Date.parse(catchNow),
  );
  assert.equal(afterMine[0]!.id, "echo-1");
  assert.equal(afterMine[0]!.formedAt, "2026-12-01T20:24:59.800Z");

  // Old Wave corrupted to "now" in local cache is repaired by server merge.
  const corrupted = mergeWaves(
    [wave("legacy", catchNow), mid, older],
    [wave("legacy", "2026-06-01T00:00:00.000Z"), mid, older],
    Date.parse(catchNow),
    { rememberedAtById: new Map([["legacy", Date.parse(catchNow)]]) },
  );
  assert.deepEqual(
    corrupted.map((w) => w.id),
    ["mid", "older", "legacy"],
  );
  assert.equal(corrupted.find((w) => w.id === "legacy")!.formedAt, "2026-06-01T00:00:00.000Z");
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
  assert.match(wavesSrc, /Missing timestamps count as OLDEST/);
  assert.match(wavesSrc, /preferServerCatchTime/);
  assert.match(wavesSrc, /when the Wave was caught\/formed/);
  assert.match(wavesSrc, /Remember-time is[\s*]+intentionally ignored/);

  const screen = readFileSync(path.join(root, "app/(tabs)/waves.tsx"), "utf8");
  assert.match(screen, /sortOffers\(/);
  assert.match(screen, /\bsortWaves\s*\(/);
  assert.match(screen, /\[waves-caught-order\]/);
  assert.match(screen, /scrollAnchor/);
  assert.match(screen, /snapNewestLeft/);
  assert.match(screen, /forceSnapToken/);
  assert.match(screen, /horizontal/);
  assert.doesNotMatch(screen, /\binverted=\{/);
  assert.doesNotMatch(screen, /flexDirection:\s*["']row-reverse["']/);

  const caught = readFileSync(path.join(root, "core/waveCaught.ts"), "utf8");
  assert.match(caught, /Preserve caller order/);

  const app = readFileSync(path.join(root, "state/AppState.tsx"), "utf8");
  assert.match(app, /Never stamp catch time as wall-clock now/);
  assert.match(app, /formedAt: wave\.formedAt \?\? null/);
  assert.match(app, /formedAt: new Date\(\)\.toISOString\(\)/);
});

test("Waves tab strip: newest formedAt left after server mutualAt sync (demo inbox)", () => {
  if (process.env.EXPO_PUBLIC_DEMO_INBOX !== "1") return;
  resetDemoInboxForTests();

  const catchNow = "2026-12-05T22:00:00.000Z";
  const older = wave("echo-older", "2026-11-01T00:00:00.000Z", null);
  older.mine.photoId = "live-a";
  older.theirs.photoId = "live-b";
  const justCaught = wave("echo-new", catchNow, null);
  justCaught.mine.photoId = "live-c";
  justCaught.theirs.photoId = "live-d";
  const afterSync = mergeWaves(
    [older, justCaught],
    [
      { ...justCaught, formedAt: "2026-11-20T12:00:00.000Z" },
      older,
    ],
    Date.parse(catchNow),
  );
  const strip = sortWaves(mergeDemoInboxWaves(afterSync));
  assert.deepEqual(
    strip.map((w) => w.id),
    ["echo-new", "echo-older"],
  );
  assert.deepEqual(
    buildWavesCaught({ waves: strip }).map((i) => i.id),
    ["echo-new", "echo-older"],
  );
  for (let i = 1; i < strip.length; i++) {
    const prev = Date.parse(strip[i - 1]!.formedAt ?? "");
    const cur = Date.parse(strip[i]!.formedAt ?? "");
    assert.ok(prev >= cur, "Waves caught strip must descend by formedAt left→right");
  }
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
    sortWaves(waves).map((w) => w.id),
    ["new", "mid", "old"],
  );
  assert.deepEqual(
    buildWavesCaught({ waves: sortWaves(waves) }).map((i) => i.id),
    ["new", "mid", "old"],
  );
});

test("same-minute Waves order by full ms timestamp; equal ms uses id tiebreak", () => {
  assert.equal(
    isoOrNull("2026-11-28 10:00:00.123456"),
    "2026-11-28T10:00:00.123Z",
  );
  const a = wave("a", "2026-11-28T10:00:00.100Z");
  const b = wave("b", "2026-11-28T10:00:00.200Z");
  const c = wave("c", "2026-11-28T10:00:00.200Z");
  assert.deepEqual(
    sortWaves([a, c, b]).map((w) => w.id),
    ["b", "c", "a"],
  );
});
