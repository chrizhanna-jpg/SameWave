import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  candidateScorePoints,
  isDefaultMatchingWeights,
  isLegacyCandidateParity,
  LEGACY_CANDIDATE_POINTS,
} from "./candidateScorePoints";
import { DEFAULT_MATCHING_CONFIG } from "./matchingConfig";
import { relatedEmotionIds } from "./relatedEmotions";

const here = path.dirname(fileURLToPath(import.meta.url));

test("default weights → legacy parity (identical points to today's hardcodes)", () => {
  const pts = candidateScorePoints(DEFAULT_MATCHING_CONFIG.weights);
  assert.equal(isDefaultMatchingWeights(DEFAULT_MATCHING_CONFIG.weights), true);
  assert.equal(isLegacyCandidateParity(pts), true);
  assert.equal(pts.emotionExact, LEGACY_CANDIDATE_POINTS.emotionExact);
  assert.equal(pts.emotionRelated, 0);
  assert.equal(pts.themeExact, LEGACY_CANDIDATE_POINTS.themeExact);
  assert.equal(pts.themeAdjacent, LEGACY_CANDIDATE_POINTS.themeAdjacent);
  assert.equal(pts.themeContains, LEGACY_CANDIDATE_POINTS.themeContains);
  assert.equal(pts.sameDayTopic, 0);
});

test("raising emotion weight doubles exact emotion points", () => {
  const pts = candidateScorePoints({
    ...DEFAULT_MATCHING_CONFIG.weights,
    emotion: DEFAULT_MATCHING_CONFIG.weights.emotion * 2,
  });
  assert.equal(pts.emotionExact, LEGACY_CANDIDATE_POINTS.emotionExact * 2);
  // Related factor still at default → related stays 0 (parity until that slider moves).
  assert.equal(pts.emotionRelated, 0);
  assert.equal(pts.themeExact, LEGACY_CANDIDATE_POINTS.themeExact);
});

test("raising topic weight scales theme buckets", () => {
  const pts = candidateScorePoints({
    ...DEFAULT_MATCHING_CONFIG.weights,
    topic: DEFAULT_MATCHING_CONFIG.weights.topic * 2,
  });
  assert.equal(pts.themeExact, LEGACY_CANDIDATE_POINTS.themeExact * 2);
  assert.equal(pts.themeAdjacent, LEGACY_CANDIDATE_POINTS.themeAdjacent * 2);
  assert.equal(pts.themeContains, LEGACY_CANDIDATE_POINTS.themeContains * 2);
  assert.equal(pts.emotionExact, LEGACY_CANDIDATE_POINTS.emotionExact);
});

test("custom relatedEmotionFactor enables related points", () => {
  const pts = candidateScorePoints({
    ...DEFAULT_MATCHING_CONFIG.weights,
    relatedEmotionFactor: 0.9,
  });
  assert.ok(pts.emotionRelated > 0);
  assert.equal(
    pts.emotionRelated,
    LEGACY_CANDIDATE_POINTS.emotionExact * 0.9,
  );
  assert.ok(relatedEmotionIds("joy").includes("fun"));
  assert.ok(relatedEmotionIds("funny").includes("fun"));
  assert.ok(relatedEmotionIds("fun").includes("funny"));
});

test("custom sameDayTopic enables same-day boost points", () => {
  const pts = candidateScorePoints({
    ...DEFAULT_MATCHING_CONFIG.weights,
    sameDayTopic: 440,
  });
  assert.equal(pts.sameDayTopic, LEGACY_CANDIDATE_POINTS.themeExact * 2);
});

test("candidates route loads matching config and injects score points", () => {
  const photos = readFileSync(path.join(here, "../routes/photos.ts"), "utf8");
  assert.match(photos, /getMatchingConfig/);
  assert.match(photos, /candidateScorePoints/);
  assert.match(photos, /pts\.emotionExact/);
  assert.match(photos, /pts\.themeExact/);
  assert.match(photos, /pts\.emotionRelated/);
  assert.match(photos, /pts\.sameDayTopic/);
  assert.match(photos, /relatedEmotionsExpr/);
  // Response shape still { photos } — build 57 compatible.
  assert.match(photos, /res\.json\(\{\s*photos:\s*withPreviews\s*\}\)/);
});
