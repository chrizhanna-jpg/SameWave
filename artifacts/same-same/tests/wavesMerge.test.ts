/**
 * Sync must not wipe a just-caught Wave when listWaves() briefly lags.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import type { Wave } from "../core/types";
import {
  LOCAL_WAVE_GRACE_MS,
  mergeWaves,
  preferWaveUri,
  upsertWave,
  wavePhotoPairKey,
} from "../core/waves";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");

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
  theirs: { photoId: theirs, uri: `https://cdn/${id}-t.jpg`, countryCode: "FR", takenAt: formedAt },
});

test("wavePhotoPairKey is order-independent", () => {
  const a = wave("w", "2026-11-29T12:00:00.000Z", "p1", "p2");
  const b = wave("w2", "2026-11-29T12:00:00.000Z", "p2", "p1");
  assert.equal(wavePhotoPairKey(a), wavePhotoPairKey(b));
});

test("preferWaveUri keeps file over https", () => {
  assert.equal(preferWaveUri("file:///mine.jpg", "https://cdn/x.jpg"), "file:///mine.jpg");
  assert.equal(preferWaveUri("https://cdn/x.jpg", "file:///mine.jpg"), "file:///mine.jpg");
  assert.equal(preferWaveUri(null, "https://cdn/x.jpg"), "https://cdn/x.jpg");
});

test("upsertWave inserts and refreshes without dropping siblings", () => {
  const a = wave("a", "2026-11-20T00:00:00.000Z");
  const b = wave("b", "2026-11-29T12:00:00.000Z");
  const first = upsertWave([a], b);
  assert.deepEqual(first.map((w) => w.id), ["b", "a"]);

  const refreshed = upsertWave(first, {
    ...b,
    mine: { ...b.mine, uri: "file:///new-mine.jpg" },
  });
  assert.equal(refreshed.length, 2);
  assert.equal(refreshed.find((w) => w.id === "b")?.mine.uri, "file:///new-mine.jpg");
});

test("upsertWave replaces a local row when the server id differs for the same pair", () => {
  const local = wave("local-temp", "2026-11-29T12:00:00.000Z", "p1", "p2");
  const server = wave("server-id", "2026-11-29T12:00:00.000Z", "p1", "p2");
  const merged = upsertWave([local], server);
  assert.equal(merged.length, 1);
  assert.equal(merged[0]?.id, "server-id");
});

test("mergeWaves keeps a just-caught local Wave when the server list omits it", () => {
  const older = wave("old", "2026-11-01T00:00:00.000Z");
  const justCaught = wave("new", "2026-11-29T20:00:00.000Z");
  const now = Date.parse("2026-11-29T20:00:30.000Z");
  // Stale sync: server still only has the older Wave.
  const merged = mergeWaves([older, justCaught], [older], now);
  assert.deepEqual(merged.map((w) => w.id).sort(), ["new", "old"]);
});

test("mergeWaves drops a local-only Wave after the grace window", () => {
  const staleLocal = wave("gone", "2026-11-29T10:00:00.000Z");
  const remote = wave("kept", "2026-11-29T11:00:00.000Z");
  const now = Date.parse("2026-11-29T10:00:00.000Z") + LOCAL_WAVE_GRACE_MS + 1;
  const merged = mergeWaves([staleLocal, remote], [remote], now);
  assert.deepEqual(merged.map((w) => w.id), ["kept"]);
});

test("mergeWaves preserves local file URI when remote returns https for the same id", () => {
  const local = wave("w", "2026-11-29T12:00:00.000Z", "m", "t", "file:///mine.jpg");
  const remote = wave("w", "2026-11-29T12:00:00.000Z", "m", "t", "https://cdn/mine.jpg");
  const merged = mergeWaves([local], [remote]);
  assert.equal(merged[0]?.mine.uri, "file:///mine.jpg");
});

test("AppState sync merges Waves instead of replacing the list", () => {
  const src = readFileSync(path.join(root, "state/AppState.tsx"), "utf8");
  assert.match(src, /backend\.listSentRipples\(\)/);
  assert.match(src, /mergeIncomingWaves\(current\.waves,\s*cached\)/);
  assert.match(src, /mergeWaves\(localClean,\s*remote/);
  assert.match(src, /rememberWave/);
  assert.match(src, /upsertWave\(current\.waves/);
  assert.doesNotMatch(
    src,
    /commit\(\(current\) => \(\{\s*\.\.\.current,\s*waves:\s*cached,\s*wavesKnown:\s*true\s*\}\)\)/,
  );
});

test("mergeWaves does not keep a local file URI when photoIds diverge", () => {
  // Local still points at a newly taken capture file under a different photo id.
  const local = wave("w", "2026-11-29T12:00:00.000Z", "m", "t", "file:///new-capture.jpg");
  const remote = wave("w", "2026-11-29T12:00:00.000Z", "other", "t", "https://cdn/other.jpg");
  const merged = mergeWaves([local], [remote]);
  assert.equal(merged[0]?.mine.photoId, "other");
  assert.equal(merged[0]?.mine.uri, "https://cdn/other.jpg");
});

test("visibleWaves resolves mine URI via ownership-checked helper", () => {
  const src = readFileSync(path.join(root, "state/AppState.tsx"), "utf8");
  assert.match(src, /resolveWaveMineDisplayUri\(wave,\s*data\.ripples\)/);
  assert.doesNotMatch(src, /ripples\[0\]\.localUri/);
});

test("Match remembers a formed Wave before navigating to the ceremony", () => {
  const match = readFileSync(path.join(root, "app/match.tsx"), "utf8");
  assert.match(match, /rememberWave/);
  assert.match(match, /result === "wave"/);
});

test("Wave ceremony remounts WaveJoin and binds top uri via resolveWaveMineDisplayUri", () => {
  const waveScreen = readFileSync(path.join(root, "app/wave/[id].tsx"), "utf8");
  assert.match(waveScreen, /key=\{wave\.id\}/);
  assert.match(waveScreen, /resolveWaveMineDisplayUri/);
  assert.match(waveScreen, /recyclingKey:\s*`wave-mine:/);
  assert.match(waveScreen, /topMineUri/);
});

test("Photo remounts on uri change and can holdUntilLoad (no file:// pin)", () => {
  const photo = readFileSync(path.join(root, "components/Photo.tsx"), "utf8");
  assert.match(photo, /recyclingKey/);
  assert.match(photo, /sourceIdentity/);
  assert.match(photo, /recyclingKey=\{sourceIdentity\}/);
  assert.match(photo, /key=\{sourceIdentity\}/);
  assert.match(photo, /holdUntilLoad/);
  // Pin approach abandoned for Ripples-received flash (Chris 30 Nov).
  assert.doesNotMatch(photo, /pinnedFileRef/);
  assert.match(photo, /\$\{baseIdentity\}\|\$\{uri\}/);
});

test("mergeWaves migrates protect across server id remap for the same pair", () => {
  const local = wave("local-temp", "2026-11-20T00:00:00.000Z", "p1", "p2");
  const server = wave("server-id", "2026-11-20T00:00:00.000Z", "p1", "p2");
  const remaps: string[] = [];
  const first = mergeWaves([local], [server], Date.parse("2026-11-29T12:00:00.000Z"), {
    protectIds: new Set(["local-temp"]),
    rememberedAtById: new Map([["local-temp", Date.parse("2026-11-29T11:00:00.000Z")]]),
    onIdRemap: (from, to) => remaps.push(`${from}->${to}`),
  });
  assert.equal(first[0]?.id, "server-id");
  assert.deepEqual(remaps, ["local-temp->server-id"]);
  // Later stale shorter sync must keep the remapped id via pair protect / remap.
  const remembered = new Map([["server-id", Date.parse("2026-11-29T11:00:00.000Z")]]);
  const afterStale = mergeWaves(first, [], Date.parse("2026-11-29T12:05:00.000Z"), {
    protectIds: new Set(["server-id"]),
    protectPairKeys: new Set(["p1|p2"]),
    rememberedAtById: remembered,
  });
  assert.equal(afterStale.length, 1);
  assert.equal(afterStale[0]?.id, "server-id");
});

test("mergeWaves never wholesale-drops protected locals when remote is shorter", () => {
  const a = wave("a", "2026-11-29T20:00:00.000Z");
  const b = wave("b", "2026-11-29T20:01:00.000Z");
  const now = Date.parse("2026-11-29T20:02:00.000Z");
  const merged = mergeWaves([a, b], [a], now, {
    protectIds: new Set(["b"]),
    rememberedAtById: new Map([["b", now]]),
  });
  assert.deepEqual(merged.map((w) => w.id).sort(), ["a", "b"]);
});

test("AppState persists remembered wave stamps across boot", () => {
  const src = readFileSync(path.join(root, "state/AppState.tsx"), "utf8");
  assert.match(src, /rememberedWaves/);
  assert.match(src, /stampRememberedWave/);
  assert.match(src, /protectPairKeys/);
  assert.match(src, /onIdRemap/);
});

test("Map keeps instance across tabs and seeds a real layout box", () => {
  const tabs = readFileSync(path.join(root, "app/(tabs)/_layout.tsx"), "utf8");
  assert.match(tabs, /detachInactiveScreens=\{false\}/);
  assert.match(tabs, /freezeOnBlur:\s*false/);
  const world = readFileSync(path.join(root, "components/WorldMap.tsx"), "utf8");
  assert.match(world, /useWindowDimensions/);
  assert.match(world, /minHeight|Math\.max\(220/);
  const map = readFileSync(path.join(root, "app/(tabs)/map.tsx"), "utf8");
  assert.match(map, /minHeight:\s*220/);
});

test("Match rememberWave refuses to pin an unrelated top uri onto a Wave", () => {
  const match = readFileSync(path.join(root, "app/match.tsx"), "utf8");
  assert.match(match, /pinMineUriForRemember/);
  assert.match(match, /formed\.mine\.photoId\s*===\s*myPhotoId/);
  assert.match(match, /formed\.theirs\.photoId\s*===\s*current\.id/);
});

test("Map tab syncs on focus so newly caught Waves paint without visiting Waves first", () => {
  const map = readFileSync(path.join(root, "app/(tabs)/map.tsx"), "utf8");
  assert.match(map, /useFocusEffect/);
  assert.match(map, /syncNow\(\{\s*force:\s*true\s*\}\)/);
});
