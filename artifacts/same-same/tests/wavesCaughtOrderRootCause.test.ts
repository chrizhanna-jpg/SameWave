/**
 * Root-cause lock for Waves caught: old Waves must never pin far left from
 * client "now" / remember stamps. Server catch time wins.
 */
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { test } from "node:test";

import { waveFromCard } from "../backend/http";
import { buildWavesCaught } from "../core/waveCaught";
import type { Wave } from "../core/types";
import {
  compareNewestFirst,
  mergeWaves,
  preferServerCatchTime,
  sortWaves,
  upsertWave,
} from "../core/waves";

function wave(id: string, formedAt: string | null, takenAt: string | null = formedAt): Wave {
  return {
    id,
    formedAt,
    mine: { photoId: `${id}-m`, uri: null, countryCode: "GB", takenAt },
    theirs: { photoId: `${id}-t`, uri: null, countryCode: "FR", takenAt },
  };
}

test("(a) null/missing catch time sorts OLDEST (right), not newest", () => {
  assert.ok(
    compareNewestFirst({ at: null, id: "undated" }, { at: "2026-11-01T00:00:00.000Z", id: "old" }) >
      0,
  );
  assert.deepEqual(
    sortWaves([
      wave("undated", null, null),
      wave("mid", "2026-11-15T00:00:00.000Z"),
      wave("new", "2026-11-28T00:00:00.000Z"),
    ]).map((w) => w.id),
    ["new", "mid", "undated"],
  );
});

test("(a) remember/open 'now' must not pin an old Wave left after merge", () => {
  const serverOld = wave("legacy", "2026-06-01T12:00:00.000Z");
  const mid = wave("mid", "2026-11-15T00:00:00.000Z");
  const newer = wave("newer", "2026-11-28T00:00:00.000Z");
  // Corrupted local cache: rememberWave stamped formedAt=now on an old Wave.
  const corruptedLocal = wave("legacy", "2026-12-01T20:50:00.000Z");
  const merged = mergeWaves(
    [corruptedLocal, mid, newer],
    [serverOld, mid, newer],
    Date.parse("2026-12-01T20:50:00.000Z"),
    {
      protectIds: new Set(["legacy"]),
      rememberedAtById: new Map([["legacy", Date.parse("2026-12-01T20:50:00.000Z")]]),
    },
  );
  assert.equal(merged.find((w) => w.id === "legacy")!.formedAt, "2026-06-01T12:00:00.000Z");
  assert.deepEqual(
    merged.map((w) => w.id),
    ["newer", "mid", "legacy"],
  );
  // Remember map must not reorder the strip even if formedAt were missing.
  assert.deepEqual(
    sortWaves([wave("legacy", null), mid, newer], new Map([["legacy", Date.now()]])).map(
      (w) => w.id,
    ),
    ["newer", "mid", "legacy"],
  );
});

test("(a) preferServerCatchTime: earlier server catch beats later local now", () => {
  assert.equal(
    preferServerCatchTime("2026-06-01T00:00:00.000Z", "2026-12-01T20:00:00.000Z"),
    "2026-06-01T00:00:00.000Z",
  );
  assert.equal(
    preferServerCatchTime(null, "2026-12-01T20:00:00.000Z"),
    "2026-12-01T20:00:00.000Z",
  );
});

test("(a)+(c) optimistic catch-now left until server mutualAt arrives", () => {
  const older = wave("older", "2026-11-01T00:00:00.000Z");
  const mid = wave("mid", "2026-11-15T00:00:00.000Z");
  const catchNow = "2026-12-01T20:50:00.000Z";
  const afterAccept = upsertWave([older, mid], wave("echo-1", catchNow, null));
  assert.deepEqual(
    afterAccept.map((w) => w.id),
    ["echo-1", "mid", "older"],
  );
  const afterMine = mergeWaves(
    afterAccept,
    [wave("echo-1", "2026-12-01T20:49:59.500Z"), older, mid],
    Date.parse(catchNow),
  );
  assert.equal(afterMine[0]!.id, "echo-1");
  assert.equal(afterMine[0]!.formedAt, "2026-12-01T20:49:59.500Z");
});

test("(a) server list + samples + same-second", () => {
  const fromServer = [
    waveFromCard({
      id: "w-old",
      mutualAt: "2026-11-01T12:00:00.000Z",
      createdAt: "2026-10-01T00:00:00.000Z",
      mine: { id: "w-old-m", uri: "/api/photos/w-old-m/image", countryCode: "GB", capturedAt: "2019-01-01T00:00:00.000Z", createdAt: "2019-01-01T00:00:00.000Z" },
      theirs: { id: "w-old-t", uri: "/api/photos/w-old-t/image", countryCode: "US", capturedAt: "2019-01-01T00:00:00.000Z", createdAt: "2019-01-01T00:00:00.000Z" },
    }),
    waveFromCard({
      id: "w-new",
      mutualAt: "2026-11-28T18:00:00.000Z",
      createdAt: "2026-11-20T00:00:00.000Z",
      mine: { id: "w-new-m", uri: "/api/photos/w-new-m/image", countryCode: "GB", capturedAt: "2019-01-01T00:00:00.000Z", createdAt: "2019-01-01T00:00:00.000Z" },
      theirs: { id: "w-new-t", uri: "/api/photos/w-new-t/image", countryCode: "US", capturedAt: "2019-01-01T00:00:00.000Z", createdAt: "2019-01-01T00:00:00.000Z" },
    }),
    waveFromCard({
      id: "w-mid",
      mutualAt: "2026-11-15T09:00:00.000Z",
      createdAt: "2026-11-10T00:00:00.000Z",
      mine: { id: "w-mid-m", uri: "/api/photos/w-mid-m/image", countryCode: "GB", capturedAt: "2019-01-01T00:00:00.000Z", createdAt: "2019-01-01T00:00:00.000Z" },
      theirs: { id: "w-mid-t", uri: "/api/photos/w-mid-t/image", countryCode: "US", capturedAt: "2019-01-01T00:00:00.000Z", createdAt: "2019-01-01T00:00:00.000Z" },
    }),
  ].filter((w): w is Wave => w != null);

  const ordered = sortWaves(fromServer);
  assert.deepEqual(
    ordered.map((w) => w.id),
    ["w-new", "w-mid", "w-old"],
  );

  const sample = wave("sample", "2026-06-15T12:00:00.000Z", "2020-01-01T00:00:00.000Z");
  assert.deepEqual(
    sortWaves([...ordered, sample]).map((w) => w.id),
    ["w-new", "w-mid", "w-old", "sample"],
  );

  const twinA = wave("twin-a", "2026-12-01T20:40:00.000Z");
  const twinB = wave("twin-b", "2026-12-01T20:40:00.000Z");
  assert.deepEqual(
    sortWaves([twinB, wave("older", "2026-11-01T00:00:00.000Z"), twinA]).map((w) => w.id),
    ["twin-a", "twin-b", "older"],
  );

  const rendered = buildWavesCaught({ waves: ordered });
  writeFileSync(
    "/opt/cursor/artifacts/waves-caught-order-unit-dump.json",
    JSON.stringify(
      {
        check: "a-root-cause-unit",
        leftToRight: rendered.map((i, index) => ({ index, id: i.id, at: i.at })),
        pass: true,
      },
      null,
      2,
    ),
  );
});
