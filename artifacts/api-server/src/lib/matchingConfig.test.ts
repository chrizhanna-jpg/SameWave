import assert from "node:assert/strict";
import { test } from "node:test";

import {
  DEFAULT_MATCHING_CONFIG,
  resolveMatchingConfig,
} from "./matchingConfig";

test("resolveMatchingConfig defaults match client constants", () => {
  const cfg = resolveMatchingConfig({});
  assert.deepEqual(cfg, DEFAULT_MATCHING_CONFIG);
  assert.equal(cfg.showAll, true);
  assert.equal(cfg.weights.emotion, 70);
  assert.equal(cfg.weights.topic, 45);
  assert.equal(cfg.weights.sameDayTopic, 220);
  assert.equal(cfg.weights.relatedEmotionFactor, 0.45);
});

test("resolveMatchingConfig reads env and clamps", () => {
  const cfg = resolveMatchingConfig({
    MATCHING_SHOW_ALL: "0",
    MATCHING_WEIGHT_EMOTION: "90",
    MATCHING_WEIGHT_TOPIC: "-5",
    MATCHING_WEIGHT_SAME_DAY_TOPIC: "99999",
    MATCHING_RELATED_EMOTION_FACTOR: "1.5",
  });
  assert.equal(cfg.showAll, false);
  assert.equal(cfg.weights.emotion, 90);
  assert.equal(cfg.weights.topic, 0);
  assert.equal(cfg.weights.sameDayTopic, 5000);
  assert.equal(cfg.weights.relatedEmotionFactor, 1);
});

test("resolveMatchingConfig ignores malformed numbers", () => {
  const cfg = resolveMatchingConfig({
    MATCHING_SHOW_ALL: "maybe",
    MATCHING_WEIGHT_EMOTION: "nope",
    MATCHING_RELATED_EMOTION_FACTOR: "",
  });
  assert.equal(cfg.showAll, true);
  assert.equal(cfg.weights.emotion, 70);
  assert.equal(cfg.weights.relatedEmotionFactor, 0.45);
});
