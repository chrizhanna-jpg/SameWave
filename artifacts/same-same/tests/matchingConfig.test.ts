import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  combinedMatchScore,
  emotionTopicScore,
  MATCH_WEIGHTS,
} from "../core/matchScore";
import {
  DEFAULT_MATCHING_CONFIG,
  parseMatchingConfig,
} from "../core/matchingConfig";
import { rankMatchCandidates } from "../core/matchDeck";
import type { Candidate } from "../core/types";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");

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

test("parseMatchingConfig falls back on malformed / empty payloads", () => {
  assert.deepEqual(parseMatchingConfig(null), DEFAULT_MATCHING_CONFIG);
  assert.deepEqual(parseMatchingConfig({}), DEFAULT_MATCHING_CONFIG);
  const weird = parseMatchingConfig({ showAll: "nope", weights: "x" });
  assert.equal(weird.showAll, true);
  assert.deepEqual(weird.weights, DEFAULT_MATCHING_CONFIG.weights);
  const partial = parseMatchingConfig({
    showAll: false,
    weights: { emotion: 99, relatedEmotionFactor: 2 },
  });
  assert.equal(partial.showAll, false);
  assert.equal(partial.weights.emotion, 99);
  assert.equal(partial.weights.topic, 45);
  assert.equal(partial.weights.relatedEmotionFactor, 1);
});

test("default soft scores match legacy MATCH_WEIGHTS", () => {
  const mine = { emotion: "joy", topic: "pets" };
  assert.equal(
    emotionTopicScore(mine, { emotion: "joy", topic: "pets" }),
    MATCH_WEIGHTS.emotion + MATCH_WEIGHTS.topic,
  );
  assert.equal(
    emotionTopicScore(mine, { emotion: "joy", topic: "dinner" }),
    MATCH_WEIGHTS.emotion,
  );
  assert.equal(
    emotionTopicScore(mine, { emotion: "anger", topic: "pets" }),
    MATCH_WEIGHTS.topic,
  );
  assert.equal(emotionTopicScore(mine, { emotion: "anger", topic: "dinner" }), 0);
});

test("custom weights change soft scores without flipping bucket order", () => {
  const mine = { emotion: "joy", topic: "pets" };
  const heavyTopic = {
    emotion: 10,
    topic: 200,
    sameDayTopic: 0,
    relatedEmotionFactor: 0.45,
  };
  assert.equal(
    emotionTopicScore(mine, { emotion: "anger", topic: "pets" }, heavyTopic),
    200,
  );
  assert.equal(
    emotionTopicScore(mine, { emotion: "joy", topic: "dinner" }, heavyTopic),
    10,
  );

  const ranked = rankMatchCandidates(
    [
      real("topic-only", 5, "pets", "anger"),
      real("same-feeling", 5, "travel", "joy"),
      real("neither", 99, "travel", "anger"),
    ],
    mine,
    { matching: { showAll: true, weights: heavyTopic } },
  );
  assert.deepEqual(
    ranked.map((c) => c.id),
    ["same-feeling", "topic-only", "neither"],
  );
});

test("relatedEmotionFactor scales related soft score", () => {
  const mine = { emotion: "joy", topic: "dinner" };
  const related = { emotion: "hope", topic: "travel" };
  const low = emotionTopicScore(mine, related, {
    emotion: 70,
    topic: 45,
    sameDayTopic: 0,
    relatedEmotionFactor: 0.1,
  });
  const high = emotionTopicScore(mine, related, {
    emotion: 70,
    topic: 45,
    sameDayTopic: 0,
    relatedEmotionFactor: 0.9,
  });
  assert.ok(high > low);
  assert.equal(low, Math.round(0.1 * 70));
  assert.equal(high, Math.round(0.9 * 70));
});

test("same-day topic boost uses configurable weight", () => {
  const day = "2026-11-28T12:00:00.000Z";
  const mine = { emotion: "joy", topic: "coffee", at: day };
  const theirs = { emotion: "anger", topic: "coffee", at: day };
  const score = combinedMatchScore(0, mine, theirs, {
    emotion: 0,
    topic: 0,
    sameDayTopic: 500,
    relatedEmotionFactor: 0.45,
  });
  assert.equal(score, 500);
});

test("Match fetches /api/config/matching with short timeout and defaults", () => {
  const client = readFileSync(path.join(root, "core/matchingConfigClient.ts"), "utf8");
  assert.match(client, /\/api\/config\/matching/);
  assert.match(client, /FETCH_MS\s*=\s*2500/);
  assert.match(client, /DEFAULT_MATCHING_CONFIG/);
  assert.match(client, /AsyncStorage/);
  const match = readFileSync(path.join(root, "app/match.tsx"), "utf8");
  assert.match(match, /fetchMatchingConfig/);
  assert.match(match, /matching,/);
  const app = readFileSync(path.join(root, "../api-server/src/app.ts"), "utf8");
  assert.match(app, /\/api\/config\/matching/);
  assert.match(app, /getMatchingConfig|resolveMatchingConfig/);
});
