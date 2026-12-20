import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  dedupeWavesByPhotoPair,
  markUnopenedWavesSeen,
  mergeWaves,
  upsertWave,
  unseenWaves,
} from "../core/waves";

import {
  countDemoPendingOffers,
  countDemoUnopenedWaves,
  DEMO_WAVE_PREFIX,
  demoInboxBuildEnabled,
  demoInboxDefaultSeenWaveIds,
  demoWaveAfterAccept,
  mergeDemoInboxOffers,
  mergeDemoInboxWaves,
  mergeDemoSentRipples,
  resolveDemoOffer,
  resetDemoInboxForTests,
  unopenedCaughtWaveCount,
  peekDemoRippleRemovedNotice,
  removeDemoUpload,
  resetDemoRippleRemovedNoticeForTests,
  isDemoUploadRemoved,
} from "../core/demoInbox";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");
const demoOn = process.env.EXPO_PUBLIC_DEMO_INBOX === "1";

test("demoInboxBuildEnabled mirrors EXPO_PUBLIC_DEMO_INBOX", () => {
  assert.equal(demoInboxBuildEnabled(), demoOn);
});

test("demo inbox injects 3 Ripples and 3 caught Waves when enabled", () => {
  resetDemoInboxForTests();
  if (!demoOn) {
    assert.equal(mergeDemoInboxOffers([]).length, 0);
    assert.equal(mergeDemoInboxWaves([]).length, 0);
    return;
  }
  assert.equal(mergeDemoInboxOffers([]).length, 3);
  assert.equal(mergeDemoInboxWaves([]).length, 3);
  assert.equal(countDemoPendingOffers(), 3);
  const seen = demoInboxDefaultSeenWaveIds();
  assert.equal(seen.length, 1);
  assert.equal(countDemoUnopenedWaves(seen), 1);
});

test("TabBar and waves screen wire demo inbox merges", () => {
  const bar = readFileSync(path.join(root, "components/TabBar.tsx"), "utf8");
  const waves = readFileSync(path.join(root, "app/(tabs)/waves.tsx"), "utf8");
  const app = readFileSync(path.join(root, "state/AppState.tsx"), "utf8");
  assert.match(bar, /demoInboxBuildEnabled/);
  assert.match(bar, /countDemoPendingOffers/);
  assert.doesNotMatch(bar, /countDemoUnopenedWaves/);
  assert.match(waves, /mergeDemoInboxOffers/);
  assert.match(waves, /mergeDemoInboxWaves/);
  assert.match(waves, /bundledInboxThumb/);
  assert.match(waves, /demoBundledThumbForPhotoId/);
  assert.match(waves, /unopenedWavesCount = newWaves\.length/);
  const waveScreen = readFileSync(path.join(root, "app/wave/[id].tsx"), "utf8");
  assert.match(waveScreen, /demoWaveBundledThumb/);
  assert.match(waveScreen, /localSource:\s*topMineBundled/);
  assert.match(waveScreen, /localSource:\s*bottomTheirsBundled/);
  assert.match(app, /resolveDemoOffer/);
  assert.match(app, /mergeDemoInboxWaves\(visibleWaves\)/);
  assert.match(app, /demoInboxDefaultSeenWaveIds/);
});

test("accepting a demo Ripple adds one unopened Wave, not a double count", () => {
  resetDemoInboxForTests();
  if (!demoOn) return;
  const seen = demoInboxDefaultSeenWaveIds();
  assert.equal(countDemoUnopenedWaves(seen), 1);
  resolveDemoOffer("demo-inbox-offer-1", "accepted");
  const upserted = demoWaveAfterAccept("demo-inbox-offer-1");
  assert.ok(upserted);
  const unified = unopenedCaughtWaveCount([upserted], seen, null);
  const doubleCounted =
    unseenWaves([upserted], seen, null).length + countDemoUnopenedWaves(seen);
  assert.equal(unified, 1);
  assert.equal(doubleCounted, 1);
});

test("clear-all by photo pair: zero new count, one accept after sync remap → 1", () => {
  resetDemoInboxForTests();
  if (!demoOn) return;
  let seen = [...demoInboxDefaultSeenWaveIds()];
  let live: import("../core/types").Wave[] = [];
  for (const offerId of [
    "demo-inbox-offer-1",
    "demo-inbox-offer-2",
    "demo-inbox-offer-3",
  ]) {
    resolveDemoOffer(offerId, "accepted");
    const formed = demoWaveAfterAccept(offerId);
    assert.ok(formed);
    live = upsertWave(live, formed);
    live = mergeWaves(live, [{ ...formed, id: `echo-${offerId}` }]);
  }
  assert.equal(unopenedCaughtWaveCount(live, seen, null), 1);

  const merged = dedupeWavesByPhotoPair(mergeDemoInboxWaves(live));
  seen = markUnopenedWavesSeen(merged, seen, null);
  assert.equal(unopenedCaughtWaveCount(live, seen, null), 0);

  const remappedLive = live.map((w, i) => ({ ...w, id: `server-remap-${i}` }));
  assert.equal(unopenedCaughtWaveCount(remappedLive, seen, null), 0);

  const newMutual: import("../core/types").Wave = {
    id: "echo-fresh-after-clear",
    formedAt: "2026-12-05T20:00:00.000Z",
    startedByMe: true,
    mine: { photoId: "live-photo-a", uri: null, countryCode: "GB", takenAt: null },
    theirs: {
      photoId: "live-photo-b",
      uri: null,
      countryCode: "FR",
      takenAt: null,
    },
  };
  live = upsertWave(remappedLive, newMutual);
  assert.equal(unopenedCaughtWaveCount(live, seen, null), 1);
});

test("ripple-to-wave path: demo caught badge unchanged after self inbox accept", () => {
  resetDemoInboxForTests();
  if (!demoOn) return;
  const seen = demoInboxDefaultSeenWaveIds();
  assert.equal(unopenedCaughtWaveCount([], seen, null), 1);

  // respondToOffer(demo): upsert formed Wave, then /echoes/mine may return the same pair under the echo id.
  resolveDemoOffer("demo-inbox-offer-1", "accepted");
  const formed = demoWaveAfterAccept("demo-inbox-offer-1");
  assert.ok(formed);
  let live: import("../core/types").Wave[] = [];
  live = upsertWave(live, formed);
  const serverEcho: import("../core/types").Wave = {
    ...formed,
    id: "echo-mutual-after-accept",
    formedAt: "2026-12-05T16:40:00.000Z",
  };
  live = mergeWaves(live, [serverEcho]);
  assert.equal(unopenedCaughtWaveCount(live, seen, null), 1);
});

test("demo inbox injects two sent Ripples for Account preview", () => {
  if (!demoOn) {
    assert.equal(mergeDemoSentRipples([]).length, 0);
    return;
  }
  assert.equal(mergeDemoSentRipples([]).length, 2);
});

test("mergeDemoInboxWaves keeps just-accepted demo Wave left of demo caught fixtures", () => {
  resetDemoInboxForTests();
  if (!demoOn) return;
  resolveDemoOffer("demo-inbox-offer-1", "accepted");
  const formed = demoWaveAfterAccept("demo-inbox-offer-1");
  assert.ok(formed);
  const merged = mergeDemoInboxWaves([formed!]);
  assert.equal(merged[0]?.id, formed!.id);
  assert.ok(
    merged.some((w) => w.id === `${DEMO_WAVE_PREFIX}caught_new_1`),
    "demo caught fixtures still present behind the fresh accept",
  );
});

test("live Wave wins strip tiebreak over demo fixture at same catch ms", () => {
  resetDemoInboxForTests();
  if (!demoOn) return;
  const stamp = "2026-12-05T22:00:00.000Z";
  resolveDemoOffer("demo-inbox-offer-1", "accepted");
  const demo = demoWaveAfterAccept("demo-inbox-offer-1");
  assert.ok(demo);
  const live: import("../core/types").Wave = {
    ...demo!,
    id: "echo-live-1",
    formedAt: stamp,
  };
  const merged = mergeDemoInboxWaves([live, { ...demo!, formedAt: stamp }]);
  assert.equal(merged[0]?.id, "echo-live-1");
});

test("demo caught Waves set startedByMe for Account Your Waves sections", () => {
  resetDemoInboxForTests();
  if (!demoOn) return;
  const merged = mergeDemoInboxWaves([]);
  const startedTrue = merged.filter((w) => w.startedByMe === true);
  const startedFalse = merged.filter((w) => w.startedByMe === false);
  assert.ok(startedTrue.length >= 1);
  assert.ok(startedFalse.length >= 1);
});

test("production eas profile does not set EXPO_PUBLIC_DEMO_INBOX", () => {
  const eas = readFileSync(path.join(root, "eas.json"), "utf8");
  assert.doesNotMatch(eas, /EXPO_PUBLIC_DEMO_INBOX/);
});

test("demo remove upload hides demo photo locally", () => {
  resetDemoInboxForTests();
  if (!demoOn) {
    removeDemoUpload("demo_photo_01");
    assert.equal(isDemoUploadRemoved("demo_photo_01"), false);
    return;
  }
  removeDemoUpload("demo_photo_01");
  assert.equal(isDemoUploadRemoved("demo_photo_01"), true);
  assert.equal(countDemoPendingOffers(), 2);
  assert.equal(peekDemoRippleRemovedNotice(), true);
  resetDemoRippleRemovedNoticeForTests();
  assert.equal(peekDemoRippleRemovedNotice(), false);
});

test("metro allows demo inbox JPEG requires without full TEST_PHOTOS", () => {
  const metro = readFileSync(path.join(root, "metro.config.js"), "utf8");
  assert.match(metro, /EXPO_PUBLIC_DEMO_INBOX/);
  assert.match(metro, /allowTestPhotoAssets/);
});