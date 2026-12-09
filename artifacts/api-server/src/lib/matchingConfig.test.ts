import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  DEFAULT_MATCHING_CONFIG,
  matchingConfigPublicBody,
  resolveMatchingConfig,
  validateMatchingConfigInput,
} from "./matchingConfig";

const here = path.dirname(fileURLToPath(import.meta.url));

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

test("validateMatchingConfigInput clamps and rejects bad weights", () => {
  const ok = validateMatchingConfigInput({
    showAll: false,
    weights: { emotion: 12, topic: 3, sameDayTopic: 9, relatedEmotionFactor: 0.2 },
  });
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.config.showAll, false);
    assert.equal(ok.config.weights.emotion, 12);
  }
  const bad = validateMatchingConfigInput({
    showAll: true,
    weights: { emotion: "abc" },
  });
  assert.equal(bad.ok, false);
  const missing = validateMatchingConfigInput(null);
  assert.equal(missing.ok, false);
});

test("matchingConfigPublicBody is build-57 shaped (no source field)", () => {
  const body = matchingConfigPublicBody({
    ...DEFAULT_MATCHING_CONFIG,
  });
  assert.deepEqual(Object.keys(body).sort(), ["showAll", "weights"]);
  assert.deepEqual(Object.keys(body.weights).sort(), [
    "emotion",
    "relatedEmotionFactor",
    "sameDayTopic",
    "topic",
  ]);
});

test("public matching route and candidates counter are wired", () => {
  const app = readFileSync(path.join(here, "../app.ts"), "utf8");
  assert.match(app, /\/api\/config\/matching/);
  assert.match(app, /getMatchingConfig/);
  assert.match(app, /matchingConfigPublicBody/);
  const photos = readFileSync(path.join(here, "../routes/photos.ts"), "utf8");
  assert.match(photos, /recordMatchPresentationFireAndForget/);
  assert.match(photos, /getMatchingConfig/);
  assert.match(photos, /candidateScorePoints/);
  const admin = readFileSync(path.join(here, "../routes/admin.ts"), "utf8");
  assert.match(admin, /\/admin\/matching/);
  assert.match(admin, /\/admin\/match-presentation/);
  const page = readFileSync(path.join(here, "../routes/moderationPage.ts"), "utf8");
  assert.match(page, /Match ranking/);
  assert.match(page, /toggleMatchRanking/);
  assert.match(page, /Match photos sent/);
  assert.match(page, /not confirmed views/);
});

test("fallback chain order documented: DB then env then defaults", () => {
  const src = readFileSync(path.join(here, "matchingConfig.ts"), "utf8");
  assert.match(src, /DB settings row → env vars → defaults|DB → env → defaults/);
  assert.match(src, /readMatchingSettingsRow/);
  assert.match(src, /resolveMatchingConfig\(env\)/);
});
