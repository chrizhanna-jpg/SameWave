import assert from "node:assert/strict";
import { test } from "node:test";

import {
  nextCandidateIndex,
  parseMatchStage,
  shouldAdvanceBottomAfterVote,
} from "../core/matchAdvance";
import {
  orderSamplePool,
  preferTopicSamples,
  withOptionalTestPhotos,
  testPhotosBuildEnabled,
} from "../core/testPhotos";
import type { Candidate } from "../core/types";
import { TEST_PHOTO_META } from "../assets/test-photos/fixtures";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));

test("parseMatchStage defaults to ripple and accepts wave", () => {
  assert.equal(parseMatchStage(undefined), "ripple");
  assert.equal(parseMatchStage("ripple"), "ripple");
  assert.equal(parseMatchStage("wave"), "wave");
  assert.equal(parseMatchStage(["wave"]), "wave");
});

test("nextCandidateIndex advances until the deck is exhausted", () => {
  assert.equal(nextCandidateIndex(0, 3), 1);
  assert.equal(nextCandidateIndex(1, 3), 2);
  assert.equal(nextCandidateIndex(2, 3), null);
  assert.equal(nextCandidateIndex(0, 0), null);
});

test("X / ripple / wave all advance the bottom photo after a vote (unless a Wave formed)", () => {
  assert.equal(
    shouldAdvanceBottomAfterVote({ deckLength: 4, currentIndex: 1, formedWave: false }),
    true,
  );
  assert.equal(
    shouldAdvanceBottomAfterVote({ deckLength: 4, currentIndex: 3, formedWave: false }),
    false,
  );
  assert.equal(
    shouldAdvanceBottomAfterVote({ deckLength: 4, currentIndex: 0, formedWave: true }),
    false,
  );
});

test("withOptionalTestPhotos stays empty when the build flag is off or toggle is off", () => {
  const live: Candidate[] = [
    {
      id: "real_1",
      score: 1,
      uri: "/api/photos/real_1/image",
      createdAt: null,
      theme: null,
      emotion: null,
    },
  ];
  assert.deepEqual(withOptionalTestPhotos(live, { useSamplePhotos: false }), live);
  // When the flag is off (unit tests / production), samples never append even if toggle is on.
  if (!testPhotosBuildEnabled()) {
    assert.deepEqual(withOptionalTestPhotos(live, { useSamplePhotos: true }), live);
  }
});

test("preferTopic leads with coffee then keeps the rest (never exclusive)", () => {
  const coffee = preferTopicSamples(TEST_PHOTO_META, "coffee");
  assert.ok(coffee.length === TEST_PHOTO_META.length, "all samples stay available");
  assert.equal(coffee[0]?.theme, "coffee");
  assert.equal(coffee[0]?.file, "02-coffee-hands.jpg");
  assert.ok(coffee.some((c) => c.theme !== "coffee"), "non-topic samples follow");
  const weekend = preferTopicSamples(TEST_PHOTO_META, "weekend");
  assert.equal(weekend.length, TEST_PHOTO_META.length, "unknown topic → full list");
  const mountains = preferTopicSamples(TEST_PHOTO_META, "mountains");
  assert.equal(mountains[0]?.theme, "mountains");
  assert.equal(mountains.length, TEST_PHOTO_META.length);
});

test("Match Pass end-of-deck keeps outgoing blur until empty scrim; morph on same-id recycle", () => {
  const match = readFileSync(path.join(here, "../app/match.tsx"), "utf8");
  assert.match(match, /avoidPhotoId:\s*fromId|avoidPhotoId:\s*lastSeen/);
  assert.match(match, /finishPassMorph\(\{ revealActions: true \}\)/);
  assert.match(match, /finishPassMorph\(\)/);
  assert.match(match, /find-timeout/);
  assert.match(match, /load === "error"\) finishPassMorph\(\{ revealActions: true \}\)/);
  assert.match(match, /more\[0\]\?\.id === fromId/);
  const emptyDeckBlock = match.slice(
    match.indexOf("if (more.length === 0)"),
    match.indexOf("setDeck(more)"),
  );
  assert.doesNotMatch(emptyDeckBlock, /finishPassMorph/);
});

test("orderSamplePool keeps unused order unless shuffle\+avoid", () => {
  const pool = [{ id: "x" }, { id: "y" }];
  assert.deepEqual(
    orderSamplePool(pool, { shuffle: false }).map((r) => r.id),
    ["x", "y"],
  );
  assert.equal(
    orderSamplePool(pool, { avoidId: "x", shuffle: false })[0]!.id,
    "y",
  );
});

test("preview sample photos stay forced on even if write asks for Off", async () => {
  const {
    writeSamplePhotosToggle,
    peekSamplePhotosToggle,
    readSamplePhotosToggle,
    subscribeSamplePhotosToggle,
  } = await import("../core/testPhotos");
  if (process.env.EXPO_PUBLIC_TEST_PHOTOS !== "1") {
    assert.equal(peekSamplePhotosToggle(), false);
    assert.equal(await readSamplePhotosToggle(), false);
    return;
  }
  let seen: boolean | null = null;
  const stop = subscribeSamplePhotosToggle((on) => {
    seen = on;
  });
  assert.equal(peekSamplePhotosToggle(), true);
  assert.equal(await readSamplePhotosToggle(), true);
  await writeSamplePhotosToggle(false);
  assert.equal(peekSamplePhotosToggle(), true);
  assert.equal(seen, true);
  stop();
});
