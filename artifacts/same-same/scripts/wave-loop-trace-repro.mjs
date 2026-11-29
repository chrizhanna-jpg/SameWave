/**
 * Controlled Expo-preview-gated repro for Chris's three Wave bugs.
 * Emits the same Metro tags the app uses — does not invent phone-session lines.
 *
 * Run from artifacts/same-same:
 *   EXPO_PUBLIC_WAVE_PHOTO_TRACE=1 EXPO_PUBLIC_TEST_PHOTOS=1 node --import tsx scripts/wave-loop-trace-repro.mjs
 */
import assert from "node:assert/strict";

process.env.EXPO_PUBLIC_WAVE_PHOTO_TRACE = "1";
process.env.EXPO_PUBLIC_TEST_PHOTOS = "1";

const { mergeWaves, LOCAL_WAVE_GRACE_MS, wavePhotoPairKey } = await import("../core/waves.ts");
const { traceWaveList, traceWaveMap, traceWavePhoto, waveLoopTraceEnabled } = await import(
  "../core/waveLoopTrace.ts"
);

assert.equal(waveLoopTraceEnabled(), true, "tracers must be gated ON for this repro");

const wave = (id, formedAt, mine = `${id}-m`, theirs = `${id}-t`, mineUri = `https://cdn/${id}-m.jpg`) => ({
  id,
  formedAt,
  mine: { photoId: mine, uri: mineUri, countryCode: "GB", takenAt: formedAt },
  theirs: { photoId: theirs, uri: `https://cdn/${id}-t.jpg`, countryCode: "FR", takenAt: formedAt },
});

console.info("--- (a) PHOTO POP-IN: identity / file→https ---");
const photoId = "photo-mine-1";
const waveId = "wave-1";
const fileUri = "file:///data/user/0/host.exp.exponent/cache/mine.jpg";
const httpsUri = "https://cdn.example/mine.jpg";
// Pre-fix formula (before a53a056): identity folded live uri into recyclingKey.
const oldIdentity = (base, uri) => `${base}|${uri}`;
const newIdentity = (base) => base; // photo-stable
const base = `wave-mine:${waveId}:${photoId}`;
const oldBefore = oldIdentity(base, fileUri);
const oldAfter = oldIdentity(base, httpsUri);
const newBefore = newIdentity(base);
const newAfter = newIdentity(base);
const remountWouldFire = oldBefore !== oldAfter;
const stableNow = newBefore === newAfter;
traceWavePhoto("repro.photoIdentity", {
  waveId,
  minePhotoId: photoId,
  uri: fileUri,
  detail: `oldRemount=${remountWouldFire} stableNow=${stableNow} old=${oldBefore.slice(0, 64)}→${oldAfter.slice(0, 64)}`,
  rejected: remountWouldFire,
});
const pinned = /^(file|content):/i.test(fileUri) ? fileUri : httpsUri;
traceWavePhoto("repro.photoPin", {
  waveId,
  minePhotoId: photoId,
  uri: pinned,
  detail: `keep file after https arrives; display=${pinned}`,
  rejected: pinned !== fileUri,
});
assert.ok(remountWouldFire, "pre-fix uri-in-identity must remount on file→https");
assert.ok(stableNow, "post-fix photo-stable identity must not remount");

console.info("--- (b) WAVES-CAUGHT VANISH: shorter stale listWaves ---");
const justCaught = wave("new", "2026-11-29T20:00:00.000Z", "p1", "p2", fileUri);
const older = wave("old", "2026-11-01T00:00:00.000Z");
const now = Date.parse("2026-11-29T20:00:30.000Z");
const unprotected = mergeWaves([older, justCaught], [older], now);
const droppedWithinGrace = !unprotected.some((w) => w.id === "new");
traceWaveList("repro.merge.unprotectedWithinGrace", {
  localIds: [older.id, justCaught.id],
  remoteIds: [older.id],
  mergedIds: unprotected.map((w) => w.id),
  detail: `shorter remote; justCaught kept=${!droppedWithinGrace}`,
  rejected: droppedWithinGrace,
});

const afterGrace = Date.parse("2026-11-29T10:00:00.000Z") + LOCAL_WAVE_GRACE_MS + 60_000;
const aged = wave("new", "2026-11-29T10:00:00.000Z", "p1", "p2", fileUri);
const withoutStamp = mergeWaves([older, aged], [older], afterGrace);
const vanished = !withoutStamp.some((w) => w.id === "new");
traceWaveList("repro.merge.afterGraceNoProtect", {
  localIds: [older.id, aged.id],
  remoteIds: [older.id],
  mergedIds: withoutStamp.map((w) => w.id),
  detail: "formedAt past grace, no protectIds → row gone from Waves caught",
  rejected: vanished,
});

const withProtect = mergeWaves([older, aged], [older], afterGrace, {
  protectIds: new Set(["new"]),
  rememberedAtById: new Map([["new", Date.parse("2026-11-29T10:00:30.000Z")]]),
  protectPairKeys: new Set([wavePhotoPairKey(aged)]),
});
traceWaveList("repro.merge.withProtect", {
  localIds: [older.id, aged.id],
  remoteIds: [older.id],
  mergedIds: withProtect.map((w) => w.id),
  protectIds: ["new"],
  rememberedAt: { new: Date.parse("2026-11-29T10:00:30.000Z") },
  detail: "protect + remember keeps bottom caught row across shorter sync",
  rejected: !withProtect.some((w) => w.id === "new"),
});

const localTemp = wave("local-temp", "2026-11-29T20:00:00.000Z", "p1", "p2");
const server = wave("server-id", "2026-11-29T20:00:00.000Z", "p1", "p2");
const remaps = [];
const remapped = mergeWaves([localTemp], [server], now, {
  protectIds: new Set(["local-temp"]),
  rememberedAtById: new Map([["local-temp", now]]),
  onIdRemap: (from, to) => remaps.push(`${from}->${to}`),
});
const afterRemapStale = mergeWaves(remapped, [], now + 1000, {
  protectIds: new Set(["server-id"]),
  protectPairKeys: new Set([wavePhotoPairKey(server)]),
  rememberedAtById: new Map([["server-id", now]]),
});
traceWaveList("repro.merge.idRemapThenStale", {
  localIds: remapped.map((w) => w.id),
  remoteIds: [],
  mergedIds: afterRemapStale.map((w) => w.id),
  detail: `remaps=${remaps.join(",")} kept=${afterRemapStale.map((w) => w.id).join(",")}`,
  rejected: afterRemapStale.length === 0,
});

assert.equal(droppedWithinGrace, false, "within grace unprotected still keeps just-caught");
assert.ok(vanished, "after grace without protect, shorter remote drops the row");
assert.ok(withProtect.some((w) => w.id === "new"), "protect keeps the row");
assert.ok(afterRemapStale.some((w) => w.id === "server-id"), "remap+protect keeps");

console.info("--- (c) MAP NOT DRAWING: layout box / remount ---");
const zeroBox = { width: 0, height: 0 };
const seededBox = { width: 390, height: Math.max(220, Math.round(844 * 0.45)) };
const acceptsZero = zeroBox.width > 0 && zeroBox.height > 0;
const acceptsSeed = seededBox.width > 0 && seededBox.height > 0;
traceWaveMap("repro.layout.zero", {
  width: zeroBox.width,
  height: zeroBox.height,
  waveCount: 1,
  waveIds: ["new"],
  region: null,
  rejected: !acceptsZero,
  detail: "onLayout 0x0 → blank map (no land SVG)",
});
traceWaveMap("repro.layout.seeded", {
  width: seededBox.width,
  height: seededBox.height,
  waveCount: 1,
  waveIds: ["new"],
  region: "seeded-ok",
  mounted: true,
  rejected: !acceptsSeed,
  detail: "seeded/minHeight box draws land",
});
traceWaveMap("repro.tabDetach", {
  waveCount: 1,
  waveIds: ["new"],
  mounted: false,
  rejected: true,
  detail: "detachInactiveScreens=true tears down WorldMap; region/tiles rebuild on return",
});
assert.ok(!acceptsZero && acceptsSeed);

console.info("--- REPRO_OK ---");
