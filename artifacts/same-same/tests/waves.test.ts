import assert from "node:assert/strict";
import { test } from "node:test";

import { mergeRipples, photoHistory, ripplesFromLegacyState } from "../core/history";
import type { Ripple, Wave } from "../core/types";
import { clipFileFor, clipTitleFor, vibeFor } from "../core/vibes";
import {
  appendWaveSeenTokens,
  dedupeWavesByPhotoPair,
  findWaveByPhotos,
  mergeWaves,
  orientOfferForViewer,
  orientWaveForViewer,
  orderPairForViewer,
  stackOrientedInboxPair,
  seenWavePairToken,
  sortWaves,
  unseenWaves,
  upsertWave,
  wavePhotoPairKey,
} from "../core/waves";
import type { Offer } from "../core/types";
import { PICKER_VIBE_IDS, VIBES } from "../data/vibes";

const wave = (id: string, formedAt: string | null, mine = `${id}-m`, theirs = `${id}-t`): Wave => ({
  id,
  formedAt,
  mine: { photoId: mine, uri: `data:${id}`, countryCode: "GB", takenAt: formedAt },
  theirs: { photoId: theirs, uri: null, countryCode: "FR", takenAt: formedAt },
});

const BASELINE = "2026-11-01T00:00:00Z";

test("Waves formed before this app was first opened go straight to the map", () => {
  const waves = [wave("old", "2026-10-01T00:00:00Z"), wave("new", "2026-11-02T00:00:00Z")];
  assert.deepEqual(unseenWaves(waves, [], BASELINE).map((w) => w.id), ["new"]);
});

test("an opened Wave is never shown as new again", () => {
  const waves = [wave("a", "2026-11-02T00:00:00Z"), wave("b", "2026-11-03T00:00:00Z")];
  assert.deepEqual(unseenWaves(waves, ["a"], BASELINE).map((w) => w.id), ["b"]);
  assert.deepEqual(unseenWaves(waves, ["a", "b"], BASELINE), []);
});

test("new Waves are opened oldest first", () => {
  const waves = [wave("later", "2026-11-05T00:00:00Z"), wave("sooner", "2026-11-02T00:00:00Z")];
  assert.deepEqual(unseenWaves(waves, [], BASELINE).map((w) => w.id), ["sooner", "later"]);
});

test("a Wave with no date is not treated as new once a baseline exists", () => {
  assert.deepEqual(unseenWaves([wave("x", null)], [], BASELINE), []);
  assert.deepEqual(unseenWaves([wave("x", null)], [], null).map((w) => w.id), ["x"]);
});

test("the map lists Waves newest first", () => {
  const sorted = sortWaves([
    wave("a", "2026-10-01T00:00:00Z"),
    wave("c", null),
    wave("b", "2026-10-09T00:00:00Z"),
  ]);
  // Missing formedAt / takenAt counts as oldest (far right) — never pins left.
  assert.deepEqual(sorted.map((w) => w.id), ["b", "a", "c"]);
});

test("sortWaves breaks equal timestamps with a stable id order", () => {
  const sorted = sortWaves([
    wave("z", "2026-10-09T00:00:00Z"),
    wave("a", "2026-10-09T00:00:00Z"),
    wave("m", "2026-10-09T00:00:00Z"),
  ]);
  assert.deepEqual(sorted.map((w) => w.id), ["a", "m", "z"]);
});

test("seen photo-pair token still hides Wave after echo id remap", () => {
  const pair = { mine: "p-m", theirs: "p-t" };
  const local = wave("optimistic-offer-id", "2026-12-05T12:00:00Z", pair.mine, pair.theirs);
  const server = wave("server-echo-id", "2026-12-05T12:01:00Z", pair.mine, pair.theirs);
  const seen = appendWaveSeenTokens([], local);
  assert.ok(seen.includes(seenWavePairToken(wavePhotoPairKey(local))));
  assert.equal(unseenWaves([server], seen, null).length, 0);
});

test("dedupeWavesByPhotoPair counts one unseen row per photo pair", () => {
  const pair = { mine: "p-m", theirs: "p-t" };
  const waves = [
    wave("optimistic-offer-id", "2026-12-05T12:00:00Z", pair.mine, pair.theirs),
    wave("server-echo-id", "2026-12-05T12:00:01Z", pair.mine, pair.theirs),
  ];
  assert.equal(unseenWaves(waves, [], null).length, 2);
  assert.equal(unseenWaves(dedupeWavesByPhotoPair(waves), [], null).length, 1);
});

test("a notification's two photo ids find the Wave in either order", () => {
  const waves = [wave("w", "2026-11-02T00:00:00Z", "p1", "p2")];
  assert.equal(findWaveByPhotos(waves, "p1", "p2")?.id, "w");
  assert.equal(findWaveByPhotos(waves, "p2", "p1")?.id, "w");
  assert.equal(findWaveByPhotos(waves, "p1", "p3"), null);
});

test("photos from the previous app are carried into the history", () => {
  const legacy = JSON.stringify({
    myPhotos: [
      {
        uri: "file:///data/photo-1.jpg",
        uploadedAt: Date.parse("2026-09-01T10:00:00Z"),
        backendId: "srv-1",
        theme: "coffee",
        tags: ["morning", 7],
        subjects: ["cup"],
        musicGenre: "calm",
        captureCountryCode: "gb",
      },
      { uri: "https://example.com/x.jpg", backendId: "srv-2", uploadedAt: "2026-09-03T10:00:00Z" },
      { uri: "file:///never-uploaded.jpg", localId: "local-only" },
      { backendId: "srv-1", uri: "file:///duplicate.jpg" },
      null,
    ],
  });
  const ripples = ripplesFromLegacyState(legacy);
  assert.deepEqual(ripples.map((r) => r.photoId), ["srv-1", "srv-2"]);
  assert.equal(ripples[0]?.localUri, "file:///data/photo-1.jpg");
  assert.equal(ripples[0]?.countryCode, "GB");
  assert.equal(ripples[0]?.vibe, "calm");
  assert.deepEqual(ripples[0]?.tags, ["morning"]);
  assert.equal(ripples[1]?.localUri, null);
});

test("unreadable old data is skipped instead of breaking the app", () => {
  assert.deepEqual(ripplesFromLegacyState(null), []);
  assert.deepEqual(ripplesFromLegacyState("{not json"), []);
  assert.deepEqual(ripplesFromLegacyState(JSON.stringify({ myPhotos: "nope" })), []);
  assert.deepEqual(ripplesFromLegacyState(JSON.stringify([1, 2])), []);
});

test("history has each photo once, newest first, with the best picture known", () => {
  const sent = (photoId: string, sentAt: string, localUri: string | null): Ripple => ({
    photoId,
    sentAt,
    localUri,
    countryCode: null,
    emotion: null,
    topic: null,
    vibe: null,
    hasRecording: false,
    theme: "",
    tags: [],
    subjects: [],
    reach: { passes: 0, lastPassAt: null, offeredIds: [] },
  });
  const merged = mergeRipples(
    [sent("a", "2026-10-02T00:00:00Z", "file:///a.jpg")],
    [sent("a", "2026-10-02T00:00:00Z", null), sent("b", "2026-10-05T00:00:00Z", null)],
  );
  assert.deepEqual(merged.map((r) => r.photoId), ["b", "a"]);
  assert.equal(merged[1]?.localUri, "file:///a.jpg");

  const history = photoHistory(merged, [
    wave("w1", "2026-10-06T00:00:00Z", "b"),
    wave("w2", "2026-10-07T00:00:00Z", "from-another-device"),
  ]);
  assert.deepEqual(history.map((h) => h.photoId), ["from-another-device", "b", "a"]);
  assert.equal(history[1]?.uri, "data:w1");
  assert.equal(history[2]?.uri, "file:///a.jpg");
});

test("every feeling offered when sending is one the server accepts and has clips", () => {
  const serverAccepts = [
    "joy", "overjoyed", "elated", "amusement", "cheers", "yum", "love", "caring", "romance",
    "gratitude", "pride", "hope", "wonder", "beautiful", "weird", "fascinated", "calm", "content", "chilling",
    "relaxed", "tired", "nostalgia", "longing", "sad", "heartbroken", "lonely", "grief",
    "fear", "scared", "afraid", "anger", "stress", "passion",
  ];
  assert.deepEqual([...VIBES.map((v) => v.id)].sort(), [...serverAccepts].sort());
  for (const id of PICKER_VIBE_IDS) {
    assert.ok(serverAccepts.includes(id), id);
    assert.ok((vibeFor(id)?.clips.length ?? 0) > 0, id);
  }
});

test("a photo always gets the same clip for its feeling", () => {
  const first = clipFileFor("calm", "photo-123");
  assert.ok(first?.endsWith(".mp3"));
  assert.equal(clipFileFor("calm", "photo-123"), first);
  assert.ok(clipTitleFor("calm", "photo-123"));
  assert.equal(clipFileFor("not-a-feeling", "photo-123"), null);
  assert.equal(clipFileFor(null, "photo-123"), null);
});

test("orientWaveForViewer swaps when server framed theirs as mine", () => {
  const own = new Set(["mine-photo"]);
  const swapped = orientWaveForViewer(
    {
      ...wave("w1", "2026-11-02T00:00:00Z", "their-photo", "mine-photo"),
      startedByMe: true,
    },
    own,
  );
  assert.equal(swapped.mine.photoId, "mine-photo");
  assert.equal(swapped.theirs.photoId, "their-photo");
  assert.equal(swapped.startedByMe, false);
});

test("orderPairForViewer puts viewer photo on top for stacked tiles", () => {
  const own = new Set(["mine-photo"]);
  const mine = { photoId: "theirs-photo", uri: "a" };
  const theirs = { photoId: "mine-photo", uri: "b" };
  const [top, bottom] = orderPairForViewer(mine, theirs, own);
  assert.equal(top.photoId, "mine-photo");
  assert.equal(bottom.photoId, "theirs-photo");
});

test("orientOfferForViewer swaps inbox offer sides for the viewer", () => {
  const own = new Set(["p-mine"]);
  const offer: Offer = {
    id: "o1",
    myPhotoId: "p-theirs",
    theirPhotoId: "p-mine",
    myUri: "data:their",
    theirUri: "data:mine",
    createdAt: "2026-11-02T00:00:00Z",
  };
  const fixed = orientOfferForViewer(offer, own);
  assert.equal(fixed.myPhotoId, "p-mine");
  assert.equal(fixed.theirPhotoId, "p-theirs");
  assert.equal(fixed.myUri, "data:mine");
  assert.equal(fixed.theirUri, "data:their");
});

test("stackOrientedInboxPair keeps viewer on top for preview when ledger only has their fixture id", () => {
  const own = new Set(["test_sample_04"]);
  const offer: Offer = {
    id: "preview-inbox-offer-1",
    myPhotoId: "test_sample_03",
    theirPhotoId: "test_sample_04",
    createdAt: "2026-11-02T00:00:00Z",
  };
  const oriented = orientOfferForViewer(offer, own);
  const mine = { photoId: oriented.myPhotoId };
  const theirs = { photoId: oriented.theirPhotoId };
  const [top] = stackOrientedInboxPair(mine, theirs);
  assert.equal(top.photoId, "test_sample_03");
});

test("stackOrientedInboxPair keeps server mine on top when ledger is empty (live inbox)", () => {
  const own = new Set<string>();
  const offer: Offer = {
    id: "echo-live-1",
    myPhotoId: "viewer-uuid",
    theirPhotoId: "sender-uuid",
    createdAt: "2026-11-02T00:00:00Z",
  };
  const oriented = orientOfferForViewer(offer, own);
  const mine = { photoId: oriented.myPhotoId };
  const theirs = { photoId: oriented.theirPhotoId };
  const [top] = stackOrientedInboxPair(mine, theirs);
  assert.equal(top.photoId, "viewer-uuid");
});

test("bundled clip registry covers every vibe file", () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { CLIP_TITLES } = require("../data/musicCredits") as {
    CLIP_TITLES: Record<string, string>;
  };
  for (const vibe of VIBES) {
    for (const encoded of vibe.clips) {
      const file = decodeURIComponent(encoded);
      assert.ok(CLIP_TITLES[file], `missing title for ${file}`);
    }
  }
});
