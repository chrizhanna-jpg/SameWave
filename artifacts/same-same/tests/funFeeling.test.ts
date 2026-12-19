/**
 * Chris: Fun as a selectable Feeling (not a Topic).
 */
import assert from "node:assert/strict";
import { test } from "node:test";

import { defaultMusicForEmotion } from "../data/emotionMusic";
import { EMOTIONS, emotionFor, filterEmotions } from "../data/emotions";

test("Fun exists as a Feeling with Chris capitalisation", () => {
  const fun = emotionFor("fun");
  assert.ok(fun);
  assert.equal(fun!.label, "Fun");
  assert.ok(EMOTIONS.some((e) => e.id === "fun" && e.label === "Fun"));
  // Keep the existing set; Fun is an addition.
  assert.ok(fun!.related.includes("funny"));
  assert.ok(EMOTIONS.length >= 22 && EMOTIONS.length <= 36);
});

test("type-ahead surfaces Fun", () => {
  assert.ok(filterEmotions("fun").some((e) => e.id === "fun"));
  assert.ok(filterEmotions("playful").some((e) => e.id === "fun"));
  assert.ok(filterEmotions("a laugh").some((e) => e.id === "fun"));
  assert.ok(!filterEmotions("amusing").some((e) => e.id === "fun"));
});

test("Fun defaults to joy music vibe", () => {
  assert.equal(defaultMusicForEmotion("fun"), "joy");
});
