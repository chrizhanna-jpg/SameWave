import assert from "node:assert/strict";
import { test } from "node:test";

import { normalizeEmotion } from "./allowedEmotions";
import { relatedEmotionIds } from "./relatedEmotions";

test("normalizeEmotion accepts canonical feeling ids", () => {
  assert.equal(normalizeEmotion("calm"), "calm");
  assert.equal(normalizeEmotion("JOY"), "joy");
  assert.equal(normalizeEmotion(" Gratitude "), "gratitude");
  assert.equal(normalizeEmotion("awe"), "awe");
  assert.equal(normalizeEmotion("WONDER"), "wonder");
  assert.equal(normalizeEmotion("tired"), "tired");
  assert.equal(normalizeEmotion("TIRED"), "tired");
  assert.equal(normalizeEmotion("stressful"), "stressful");
  assert.equal(normalizeEmotion("INTENSE"), "intense");
  assert.equal(normalizeEmotion("weird"), "weird");
  assert.equal(normalizeEmotion("WEIRD"), "weird");
  assert.equal(normalizeEmotion("curious"), "curious");
  assert.equal(normalizeEmotion("CURIOUS"), "curious");
  assert.equal(normalizeEmotion("beautiful"), "beautiful");
  assert.equal(normalizeEmotion("BEAUTIFUL"), "beautiful");
  assert.equal(normalizeEmotion("celebrating"), "celebrating");
  assert.equal(normalizeEmotion("CELEBRATING"), "celebrating");
  assert.equal(normalizeEmotion("funny"), "funny");
  assert.equal(normalizeEmotion("FUNNY"), "funny");
  assert.equal(normalizeEmotion("laughing"), "laughing");
  assert.equal(normalizeEmotion("LAUGHING"), "laughing");
  assert.equal(normalizeEmotion("delicious"), "delicious");
  assert.equal(normalizeEmotion("DELICIOUS"), "delicious");
});

test("funny and fun are related for candidate scoring", () => {
  assert.ok(relatedEmotionIds("fun").includes("funny"));
  assert.ok(relatedEmotionIds("funny").includes("fun"));
  assert.ok(relatedEmotionIds("funny").includes("joy"));
  assert.ok(relatedEmotionIds("joy").includes("fun"));
  assert.ok(relatedEmotionIds("laughing").includes("funny"));
  assert.ok(relatedEmotionIds("delicious").includes("joy"));
});

test("POST /photos accepts funny — unknown feelings still rejected", () => {
  assert.equal(normalizeEmotion("funny"), "funny");
  assert.equal(normalizeEmotion("hilarious"), null);
});

test("normalizeEmotion returns null for unknown or missing", () => {
  assert.equal(normalizeEmotion(null), null);
  assert.equal(normalizeEmotion(undefined), null);
  assert.equal(normalizeEmotion(""), null);
  assert.equal(normalizeEmotion("chilling"), null);
  assert.equal(normalizeEmotion("cheers"), null);
  assert.equal(normalizeEmotion("surprised"), null);
  assert.equal(normalizeEmotion(1), null);
});
