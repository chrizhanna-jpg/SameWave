import assert from "node:assert/strict";
import { test } from "node:test";

import { defaultMusicForEmotion } from "../data/emotionMusic";
import {
  EMOTIONS,
  emotionAffinity,
  emotionDisplayLabel,
  emotionFor,
  filterEmotions,
} from "../data/emotions";

test("Laughing exists as a Feeling with Chris capitalisation", () => {
  const laughing = emotionFor("laughing");
  assert.ok(laughing);
  assert.equal(laughing!.label, "Laughing");
  assert.equal(laughing!.description, "Amused, tickled, or caught in giggles");
  assert.ok(laughing!.related.includes("joy"));
  assert.ok(laughing!.related.includes("funny"));
  assert.ok(laughing!.aliases.includes("hilarious"));
  assert.ok(EMOTIONS.some((e) => e.id === "laughing" && e.label === "Laughing"));
  const celebratingIdx = EMOTIONS.findIndex((e) => e.id === "celebrating");
  assert.equal(EMOTIONS[celebratingIdx + 1]?.id, "laughing");
});

test("type-ahead surfaces Laughing for everyday comedy words", () => {
  assert.ok(filterEmotions("laughing").some((e) => e.id === "laughing"));
  assert.equal(filterEmotions("laughing")[0]?.id, "laughing");
  assert.equal(filterEmotions("hilarious")[0]?.id, "laughing");
  assert.equal(filterEmotions("giggle")[0]?.id, "laughing");
  assert.ok(filterEmotions("lol").some((e) => e.id === "laughing"));
  assert.ok(filterEmotions("comedy").some((e) => e.id === "laughing"));
  assert.ok(filterEmotions("laugh").some((e) => e.id === "laughing"));
});

test("Laughing relates to Happy and Funny for matching", () => {
  assert.ok(emotionAffinity("laughing", "joy") > 0);
  assert.ok(emotionAffinity("laughing", "fun") > 0);
  assert.ok(emotionAffinity("funny", "laughing") > 0);
  assert.equal(emotionAffinity("laughing", "anger"), 0);
});

test("Laughing defaults to the joy music vibe", () => {
  assert.equal(defaultMusicForEmotion("laughing"), "joy");
});

test("label fallback shows Laughing for the id", () => {
  assert.equal(emotionDisplayLabel("laughing"), "Laughing");
});