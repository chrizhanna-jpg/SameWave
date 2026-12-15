import assert from "node:assert/strict";
import { test } from "node:test";

import {
  isMatchableCandidate,
  isStockOrDemoCandidate,
  isStrongMatchCard,
  matchRankBucket,
  rankMatchCandidates,
} from "../core/matchDeck";
import type { Candidate } from "../core/types";

const real = (
  id: string,
  score: number,
  theme: string | null = null,
  emotion: string | null = null,
): Candidate => ({
  id,
  score,
  uri: `/api/photos/${id}/image`,
  createdAt: "2026-11-01T00:00:00Z",
  theme,
  emotion,
});

const mine = { emotion: "joy", topic: "pets" };

const mixedDeck = () => [
  real("related-feeling", 40, "dinner", "hope"),
  real("topic-only", 30, "pets", "anger"),
  real("same-feeling-topic", 10, "pets", "joy"),
  real("same-feeling", 12, "travel", "joy"),
  real("neither", 50, "travel", "anger"),
  {
    id: "stock_pool_v1_x",
    score: 99,
    uri: "https://images.unsplash.com/photo-x",
    createdAt: null,
    theme: "pets",
    emotion: "joy",
  } as Candidate,
];

const R2_DISPLAY =
  "https://pub-3a1b018107ce45e59f0b7de33b8f4f04.r2.dev/photos/11111111-1111-4111-8111-111111111111/display";

test("stock ids, Unsplash hosts, and R2/api uploads are classified correctly", () => {
  assert.equal(
    isStockOrDemoCandidate({
      id: "stock_pool_v1_abc",
      uri: "/api/photos/stock_pool_v1_abc/image",
    }),
    true,
  );
  assert.equal(
    isStockOrDemoCandidate({
      id: "live-a",
      uri: "https://images.unsplash.com/photo-1?w=960",
    }),
    true,
  );
  assert.equal(
    isStockOrDemoCandidate({ id: "live-b", uri: R2_DISPLAY }),
    false,
  );
  assert.equal(
    isMatchableCandidate({ id: "live-c", uri: "/api/photos/live-c/image" }),
    true,
  );
  assert.equal(isMatchableCandidate(real("live-1", 12, "pets", "joy")), true);
});

test("rankMatchCandidates keeps R2 https members and drops Unsplash stock rows", () => {
  const r2: Candidate = {
    ...real("member-r2", 88, "pets", "joy"),
    uri: R2_DISPLAY,
  };
  const ranked = rankMatchCandidates(
    [
      r2,
      {
        id: "stock_row",
        score: 99,
        uri: "https://images.unsplash.com/photo-x",
        createdAt: null,
        theme: "pets",
        emotion: "joy",
      } as Candidate,
    ],
    mine,
  );
  assert.deepEqual(ranked.map((c) => c.id), ["member-r2"]);
});

test("defaults (showAll true): neither goes last; matching order unchanged", () => {
  const ranked = rankMatchCandidates(mixedDeck(), mine);
  assert.deepEqual(
    ranked.map((c) => c.id),
    ["same-feeling-topic", "same-feeling", "related-feeling", "topic-only", "neither"],
  );
  assert.equal(ranked.some((c) => c.id === "stock_pool_v1_x"), false);
});

test("showAll false: neither feeling nor topic is dropped (legacy)", () => {
  const ranked = rankMatchCandidates(mixedDeck(), mine, { showAll: false });
  assert.deepEqual(
    ranked.map((c) => c.id),
    ["same-feeling-topic", "same-feeling", "related-feeling", "topic-only"],
  );
  assert.equal(ranked.some((c) => c.id === "neither"), false);
});

test("matching.showAll false reproduces legacy filter", () => {
  const ranked = rankMatchCandidates(mixedDeck(), mine, {
    matching: { showAll: false },
  });
  assert.equal(ranked.some((c) => c.id === "neither"), false);
});

test("own photos and exclude ids are dropped", () => {
  const ranked = rankMatchCandidates(
    [real("mine-1", 20, "pets", "joy"), real("theirs", 15, "pets", "joy")],
    { emotion: "joy", topic: "pets" },
    { ownPhotoIds: ["mine-1"], excludeIds: [] },
  );
  assert.deepEqual(
    ranked.map((c) => c.id),
    ["theirs"],
  );
});

test("inbound wavedAtYou candidates sort ahead of equal-tier peers", () => {
  const inbound: Candidate = { ...real("inbound", 5, "pets", "joy"), wavedAtYou: true };
  const ranked = rankMatchCandidates(
    [real("local", 40, "pets", "joy"), inbound],
    mine,
  );
  assert.deepEqual(
    ranked.map((c) => c.id),
    ["inbound", "local"],
  );
});

test("same country and newer recency win equal-tier tie-breaks", () => {
  const olderAbroad: Candidate = {
    ...real("abroad-old", 20, "travel", "joy"),
    countryCode: "FR",
    createdAt: "2026-10-01T00:00:00Z",
  };
  const newerHome: Candidate = {
    ...real("home-new", 20, "travel", "joy"),
    countryCode: "GB",
    createdAt: "2026-11-01T00:00:00Z",
  };
  const olderHome: Candidate = {
    ...real("home-old", 20, "travel", "joy"),
    countryCode: "GB",
    createdAt: "2026-09-01T00:00:00Z",
  };
  const ranked = rankMatchCandidates([olderAbroad, olderHome, newerHome], mine, {
    countryCode: "GB",
    dailyTopicId: null,
  });
  assert.deepEqual(
    ranked.map((c) => c.id),
    ["home-new", "home-old", "abroad-old"],
  );
});

test("Daily topic boosts within the same feeling tier", () => {
  const ranked = rankMatchCandidates(
    [real("other-topic", 50, "travel", "joy"), real("daily", 10, "coffee", "joy")],
    mine,
    { dailyTopicId: "coffee" },
  );
  assert.deepEqual(
    ranked.map((c) => c.id),
    ["daily", "other-topic"],
  );
});

test("bucket helper is feeling-first; neither has tier -1", () => {
  assert.equal(
    matchRankBucket({ emotion: "joy", topic: "pets" }, { emotion: "joy", topic: "pets" })?.bucket,
    "same-feeling+topic",
  );
  assert.equal(
    matchRankBucket({ emotion: "joy", topic: "pets" }, { emotion: "joy", topic: "dinner" })?.bucket,
    "same-feeling",
  );
  assert.equal(
    matchRankBucket({ emotion: "joy", topic: "pets" }, { emotion: "hope", topic: "pets" })?.bucket,
    "related-feeling+topic",
  );
  assert.equal(
    matchRankBucket({ emotion: "joy", topic: "pets" }, { emotion: "hope", topic: "dinner" })?.bucket,
    "related-feeling",
  );
  assert.equal(
    matchRankBucket({ emotion: "joy", topic: "pets" }, { emotion: "anger", topic: "pets" })?.bucket,
    "topic-only",
  );
  const neither = matchRankBucket(
    { emotion: "joy", topic: "pets" },
    { emotion: "anger", topic: "dinner" },
  );
  assert.equal(neither.bucket, "neither");
  assert.equal(neither.tier, -1);
  assert.equal(
    isStrongMatchCard({ emotion: "joy", topic: "pets" }, { emotion: "anger", topic: "dinner" }),
    false,
  );
});
