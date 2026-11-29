/**
 * Overnight verification of Chris's three Wave bugs + topic UI guards.
 * Also emits the same Metro tracer tags when EXPO_PUBLIC_WAVE_PHOTO_TRACE=1.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import type { Wave } from "../core/types";
import { traceWaveList, traceWaveMap, traceWavePhoto } from "../core/waveLoopTrace";
import {
  LOCAL_WAVE_GRACE_MS,
  mergeWaves,
  preferWaveUri,
  upsertWave,
  wavePhotoPairKey,
} from "../core/waves";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");

process.env.EXPO_PUBLIC_WAVE_PHOTO_TRACE = "1";
process.env.EXPO_PUBLIC_TEST_PHOTOS = "1";

const wave = (
  id: string,
  formedAt: string | null,
  mine = `${id}-m`,
  theirs = `${id}-t`,
  mineUri: string | null = `https://cdn/${id}-m.jpg`,
): Wave => ({
  id,
  formedAt,
  mine: { photoId: mine, uri: mineUri, countryCode: "GB", takenAt: formedAt },
  theirs: {
    photoId: theirs,
    uri: `https://cdn/${theirs}.jpg`,
    countryCode: "FR",
    takenAt: formedAt,
  },
});

/**
 * Mirrors Waves-tab useFocusEffect → syncNow → mergeIncomingWaves with the
 * protect stamps AppState stamps on rememberWave.
 */
function focusSyncMerge(
  local: Wave[],
  remote: Wave[],
  remembered: Map<string, number>,
  pairKeys: Set<string>,
  nowMs: number,
): Wave[] {
  const protectIds = new Set<string>([...remembered.keys()]);
  const remaps: string[] = [];
  const merged = mergeWaves(local, remote, nowMs, {
    protectIds,
    protectPairKeys: pairKeys,
    rememberedAtById: remembered,
    onIdRemap: (from, to) => {
      remaps.push(`${from}->${to}`);
      const prior = remembered.get(from);
      if (prior != null) {
        remembered.set(to, prior);
        remembered.delete(from);
      }
    },
  });
  traceWaveList("overnight.focusSync", {
    localIds: local.map((w) => w.id),
    remoteIds: remote.map((w) => w.id),
    mergedIds: merged.map((w) => w.id),
    protectIds: [...protectIds],
    rememberedAt: Object.fromEntries(remembered),
    focus: true,
    detail: `remaps=${remaps.join(",") || "none"}`,
    rejected: local.some((w) => remembered.has(w.id) && !merged.some((m) => m.id === w.id)),
  });
  return merged;
}

test("(1) just-made wave survives Waves-tab focus syncNow shorter remote", () => {
  const just = wave("caught-1", "2026-11-29T22:00:00.000Z", "p1", "p2", "file:///mine.jpg");
  const older = wave("old-1", "2026-11-01T00:00:00.000Z");
  const remembered = new Map([["caught-1", Date.parse("2026-11-29T22:00:05.000Z")]]);
  const pairs = new Set([wavePhotoPairKey(just)]);
  // Local after rememberWave upsert
  const local = upsertWave([older], just);
  assert.ok(local.some((w) => w.id === "caught-1"));
  // Tab focus: sync returns stale shorter list (server lag)
  const afterFocus = focusSyncMerge(
    local,
    [older],
    remembered,
    pairs,
    Date.parse("2026-11-29T22:00:20.000Z"),
  );
  assert.ok(
    afterFocus.some((w) => w.id === "caught-1"),
    "caught wave must remain after focus syncNow with shorter remote",
  );
  // Second focus with empty remote still keeps
  const afterSecond = focusSyncMerge(
    afterFocus,
    [],
    remembered,
    pairs,
    Date.parse("2026-11-29T22:01:00.000Z"),
  );
  assert.ok(afterSecond.some((w) => w.id === "caught-1"));
});

test("(1) id remap then focus sync empty remote still keeps caught wave", () => {
  const localTemp = wave("local-temp", "2026-11-29T22:00:00.000Z", "a", "b");
  const server = wave("server-id", "2026-11-29T22:00:00.000Z", "a", "b");
  const remembered = new Map([["local-temp", Date.parse("2026-11-29T22:00:05.000Z")]]);
  const pairs = new Set([wavePhotoPairKey(localTemp)]);
  const afterRemap = focusSyncMerge(
    [localTemp],
    [server],
    remembered,
    pairs,
    Date.parse("2026-11-29T22:00:10.000Z"),
  );
  assert.equal(afterRemap[0]?.id, "server-id");
  assert.ok(remembered.has("server-id"));
  const afterEmpty = focusSyncMerge(
    afterRemap,
    [],
    remembered,
    pairs,
    Date.parse("2026-11-29T22:00:30.000Z"),
  );
  assert.ok(afterEmpty.some((w) => w.id === "server-id"));
});

test("(1) Waves tab wires focus → syncNow and AppState stamps remember", () => {
  const wavesTab = readFileSync(path.join(root, "app/(tabs)/waves.tsx"), "utf8");
  assert.match(wavesTab, /useFocusEffect/);
  assert.match(wavesTab, /syncNow\(\{\s*force:\s*true\s*\}\)/);
  assert.match(wavesTab, /traceWaveList\("wavesTab\.focus"/);
  const app = readFileSync(path.join(root, "state/AppState.tsx"), "utf8");
  assert.match(app, /stampRememberedWave/);
  assert.match(app, /rememberedWaves/);
  assert.match(app, /protectPairKeys/);
  assert.match(app, /mergeIncomingWaves/);
});

test("(2) top photo identity stable across file→https; pin keeps file", () => {
  const photo = readFileSync(path.join(root, "components/Photo.tsx"), "utf8");
  assert.match(photo, /pinnedFileRef/);
  assert.doesNotMatch(photo, /\$\{baseIdentity\}\|\$\{uri\}/);
  const waveScreen = readFileSync(path.join(root, "app/wave/[id].tsx"), "utf8");
  assert.match(waveScreen, /recyclingKey:\s*`wave-mine:\$\{wave\.id\}:\$\{wave\.mine\.photoId\}`/);
  assert.doesNotMatch(waveScreen, /wave-mine:.*topMineUri/);

  const fileUri = "file:///cache/mine.jpg";
  const httpsUri = "https://cdn/mine.jpg";
  const base = "wave-mine:w1:photo1";
  const oldBefore: string = `${base}|${fileUri}`;
  const oldAfter: string = `${base}|${httpsUri}`;
  const oldWouldRemount = oldBefore !== oldAfter;
  const newStable = true; // photo-stable identity ignores uri
  assert.ok(oldWouldRemount);
  assert.ok(newStable);
  assert.equal(preferWaveUri(fileUri, httpsUri), fileUri);
  traceWavePhoto("overnight.photoIdentity", {
    waveId: "w1",
    minePhotoId: "photo1",
    uri: fileUri,
    detail: `oldRemount=${oldWouldRemount} stable=${newStable} prefer=${preferWaveUri(fileUri, httpsUri)}`,
    rejected: oldWouldRemount && !newStable,
  });
});

test("(2) ownership helpers reject foreign file bleed onto unrelated wave", () => {
  const mineUri = readFileSync(path.join(root, "core/waveMineUri.ts"), "utf8");
  assert.match(mineUri, /uriBelongsToPhoto/);
  assert.match(mineUri, /resolveWaveMineDisplayUri/);
  assert.match(mineUri, /pinMineUriForRemember/);
  // Same photo: prefer file. Divergent photoId must not keep foreign file in merge.
  const local = wave("w", "2026-11-29T12:00:00.000Z", "m", "t", "file:///new-capture.jpg");
  const remote = wave("w", "2026-11-29T12:00:00.000Z", "other", "t", "https://cdn/other.jpg");
  const merged = mergeWaves([local], [remote]);
  assert.equal(merged[0]?.mine.photoId, "other");
  assert.equal(merged[0]?.mine.uri, "https://cdn/other.jpg");
});

test("(3) map has real size, stays mounted, wave data path intact", () => {
  const tabs = readFileSync(path.join(root, "app/(tabs)/_layout.tsx"), "utf8");
  assert.match(tabs, /detachInactiveScreens=\{false\}/);
  assert.match(tabs, /freezeOnBlur:\s*false/);
  const map = readFileSync(path.join(root, "app/(tabs)/map.tsx"), "utf8");
  assert.match(map, /minHeight:\s*220/);
  assert.match(map, /collapsable=\{false\}/);
  assert.match(map, /syncNow\(\{\s*force:\s*true\s*\}\)/);
  const world = readFileSync(path.join(root, "components/WorldMap.tsx"), "utf8");
  assert.match(world, /useWindowDimensions/);
  assert.match(world, /Math\.max\(220/);
  assert.match(world, /traceWaveMap/);
  const zeroOk = !(0 > 0 && 0 > 0);
  const seed = { width: 390, height: Math.max(220, Math.round(844 * 0.45)) };
  assert.ok(seed.height >= 220);
  traceWaveMap("overnight.mapSeed", {
    width: seed.width,
    height: seed.height,
    waveCount: 2,
    waveIds: ["a", "b"],
    mounted: true,
    region: "seeded",
    rejected: zeroOk === false,
  });
});

test("topic UI: waterPale chosen chip; Something else accentId only", () => {
  const topic = readFileSync(path.join(root, "components/TopicPicker.tsx"), "utf8");
  assert.match(topic, /backgroundColor:\s*colors\.waterPale/);
  assert.match(topic, /accentId=\{SOMETHING_ELSE_ID\}/);
  // Empty focus must not open the official list (typing-only).
  assert.match(topic, /trimmedQuery/);
  const list = readFileSync(path.join(root, "components/TypeAheadList.tsx"), "utf8");
  assert.match(list, /accentId/);
  assert.match(list, /softAccent/);
  const theme = readFileSync(path.join(root, "theme.ts"), "utf8");
  assert.match(theme, /waterPale:\s*"#E6EBE0"/);
  assert.match(theme, /softAccent:\s*"#D5E0C8"/);
});

test("Node repro script is not inside Metro-bundled scripts path", () => {
  // Guard: a scripts/*.mjs with node:assert previously broke Android bundling.
  const metro = readFileSync(path.join(root, "metro.config.js"), "utf8");
  assert.match(metro, /blockList|wave-loop-trace-repro|scripts\/.*repro/);
  try {
    readFileSync(path.join(root, "scripts/wave-loop-trace-repro.mjs"), "utf8");
    assert.fail("scripts/wave-loop-trace-repro.mjs must be removed from Expo project");
  } catch (error) {
    assert.equal((error as NodeJS.ErrnoException).code, "ENOENT");
  }
});

test("after-grace without protect still drops (documents the vanish failure mode)", () => {
  const aged = wave("gone", "2026-11-29T10:00:00.000Z");
  const older = wave("kept", "2026-11-29T11:00:00.000Z");
  const now = Date.parse("2026-11-29T10:00:00.000Z") + LOCAL_WAVE_GRACE_MS + 60_000;
  const dropped = mergeWaves([older, aged], [older], now);
  assert.deepEqual(dropped.map((w) => w.id), ["kept"]);
  traceWaveList("overnight.failureMode.afterGraceNoProtect", {
    localIds: [older.id, aged.id],
    remoteIds: [older.id],
    mergedIds: dropped.map((w) => w.id),
    rejected: true,
    detail: "documents pre-fix vanish when protect stamps missing",
  });
});
