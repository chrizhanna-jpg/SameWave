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

test("Delicious exists as a Feeling with Chris capitalisation", () => {
  const delicious = emotionFor("delicious");
  assert.ok(delicious);
  assert.equal(delicious!.label, "Delicious");
  assert.equal(delicious!.description, "Savouring something tasty or mouthwatering");
  assert.ok(delicious!.related.includes("joy"));
  assert.ok(delicious!.aliases.includes("foodie"));
  assert.ok(delicious!.aliases.includes("mouthwatering"));
  assert.ok(EMOTIONS.some((e) => e.id === "delicious" && e.label === "Delicious"));
  const laughingIdx = EMOTIONS.findIndex((e) => e.id === "laughing");
  assert.equal(EMOTIONS[laughingIdx + 1]?.id, "delicious");
});

test("type-ahead surfaces Delicious for everyday food words", () => {
  assert.ok(filterEmotions("delicious").some((e) => e.id === "delicious"));
  assert.equal(filterEmotions("delicious")[0]?.id, "delicious");
  assert.equal(filterEmotions("yum")[0]?.id, "delicious");
  assert.equal(filterEmotions("tasty")[0]?.id, "delicious");
  assert.equal(filterEmotions("hungry")[0]?.id, "delicious");
  assert.ok(filterEmotions("food").some((e) => e.id === "delicious"));
  assert.ok(filterEmotions("cooking").some((e) => e.id === "delicious"));
});

test("Delicious relates to Happy for matching", () => {
  assert.ok(emotionAffinity("delicious", "joy") > 0);
  assert.ok(emotionAffinity("delicious", "celebrating") > 0);
  assert.equal(emotionAffinity("delicious", "anger"), 0);
});

test("Delicious defaults to the joy music vibe", () => {
  assert.equal(defaultMusicForEmotion("delicious"), "joy");
});

test("label fallback shows Delicious for the id", () => {
  assert.equal(emotionDisplayLabel("delicious"), "Delicious");
});