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

test("Celebrating exists as a Feeling with Chris capitalisation", () => {
  const celebrating = emotionFor("celebrating");
  assert.ok(celebrating);
  assert.equal(celebrating!.label, "Celebrating");
  assert.equal(celebrating!.description, "Festive joy at an occasion or milestone");
  assert.ok(celebrating!.related.includes("joy"));
  assert.ok(celebrating!.aliases.includes("merry"));
  assert.ok(EMOTIONS.some((e) => e.id === "celebrating" && e.label === "Celebrating"));
  const funIdx = EMOTIONS.findIndex((e) => e.id === "fun");
  assert.equal(EMOTIONS[funIdx + 1]?.id, "funny");
  const overjoyedIdx = EMOTIONS.findIndex((e) => e.id === "overjoyed");
  assert.equal(EMOTIONS[overjoyedIdx + 1]?.id, "celebrating");
});

test("type-ahead surfaces Celebrating", () => {
  assert.ok(filterEmotions("celebrating").some((e) => e.id === "celebrating"));
  assert.equal(filterEmotions("celebrating")[0]?.id, "celebrating");
  assert.ok(filterEmotions("jubilant").some((e) => e.id === "celebrating"));
});

test("Celebrating relates to Happy for matching", () => {
  assert.ok(emotionAffinity("celebrating", "joy") > 0);
  assert.ok(emotionAffinity("celebrating", "gratitude") > 0);
  assert.equal(emotionAffinity("celebrating", "anger"), 0);
});

test("Celebrating defaults to the joy music vibe", () => {
  assert.equal(defaultMusicForEmotion("celebrating"), "joy");
});

test("label fallback shows Celebrating for the id", () => {
  assert.equal(emotionDisplayLabel("celebrating"), "Celebrating");
});