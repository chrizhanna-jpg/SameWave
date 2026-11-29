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
  assert.match(src, /mergeIncomingWaves\(current\.waves,\s*cached\)/);
  assert.match(src, /mergeWaves\(local,\s*remote/);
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

test("visibleWaves overlays local Ripple URI only by matching photoId", () => {
  const src = readFileSync(path.join(root, "state/AppState.tsx"), "utf8");
  assert.match(src, /localByPhoto\.get\(wave\.mine\.photoId\)/);
  assert.match(src, /Never fall back to "latest ripple"/);
  assert.doesNotMatch(src, /ripples\[0\]\.localUri/);
});

test("Match remembers a formed Wave before navigating to the ceremony", () => {
  const match = readFileSync(path.join(root, "app/match.tsx"), "utf8");
  assert.match(match, /rememberWave/);
  assert.match(match, /result === "wave"/);
});

test("Wave ceremony remounts WaveJoin and binds top uri to matching mine photoId", () => {
  const waveScreen = readFileSync(path.join(root, "app/wave/[id].tsx"), "utf8");
  assert.match(waveScreen, /key=\{wave\.id\}/);
  assert.match(waveScreen, /mineRipple\?\.photoId\s*===\s*wave\.mine\.photoId/);
  assert.match(waveScreen, /recyclingKey:\s*`wave-mine:/);
  // Uri is part of the recycling key so a new capture remounts the top slot.
  assert.match(waveScreen, /wave-mine:\$\{wave\.id\}:\$\{wave\.mine\.photoId\}:\$\{/);
});

test("Photo clears recycled bitmaps via recyclingKey / sourceIdentity including uri", () => {
  const photo = readFileSync(path.join(root, "components/Photo.tsx"), "utf8");
  assert.match(photo, /recyclingKey/);
  assert.match(photo, /sourceIdentity/);
  assert.match(photo, /recyclingKey=\{sourceIdentity\}/);
  assert.match(photo, /key=\{sourceIdentity\}/);
  // A newly taken file uri must change identity even when photoId is unchanged.
  assert.match(photo, /\$\{baseIdentity\}\|\$\{uri\}/);
});

test("Match rememberWave refuses to pin an unrelated top uri onto a Wave", () => {
  const match = readFileSync(path.join(root, "app/match.tsx"), "utf8");
  assert.match(match, /formed\.mine\.photoId\s*===\s*myPhotoId/);
  assert.match(match, /formed\.theirs\.photoId\s*===\s*current\.id/);
});

test("Map tab syncs on focus so newly caught Waves paint without visiting Waves first", () => {
  const map = readFileSync(path.join(root, "app/(tabs)/map.tsx"), "utf8");
  assert.match(map, /useFocusEffect/);
  assert.match(map, /syncNow\(\{\s*force:\s*true\s*\}\)/);
});
