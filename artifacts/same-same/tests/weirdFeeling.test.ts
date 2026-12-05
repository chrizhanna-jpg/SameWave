/**
 * Chris: Weird as a selectable Feeling (odd / strange / a bit off).
 */
import assert from "node:assert/strict";
import { test } from "node:test";

import { photoMetaChipText } from "../core/photoMeta";
import { defaultMusicForEmotion } from "../data/emotionMusic";
import {
  EMOTIONS,
  emotionAffinity,
  emotionDisplayLabel,
  emotionFor,
  filterEmotions,
} from "../data/emotions";

test("Weird exists as a Feeling with Chris capitalisation", () => {
  const weird = emotionFor("weird");
  assert.ok(weird);
  assert.equal(weird!.label, "Weird");
  assert.equal(weird!.description, "Odd, strange or just a bit off");
  assert.deepEqual([...weird!.related].sort(), ["awe", "curious", "fun", "wonder"]);
  assert.ok(weird!.aliases.includes("odd"));
  assert.ok(weird!.aliases.includes("funny peculiar"));
  assert.ok(EMOTIONS.some((e) => e.id === "weird" && e.label === "Weird"));
  assert.ok(EMOTIONS.length >= 23 && EMOTIONS.length <= 31);
  // Sits after Surprised · Wonder · Beautiful · Curious.
  const aweIdx = EMOTIONS.findIndex((e) => e.id === "awe");
  assert.equal(EMOTIONS[aweIdx + 3]?.id, "weird");
});

test("type-ahead surfaces Weird", () => {
  assert.ok(filterEmotions("weird").some((e) => e.id === "weird"));
  assert.ok(filterEmotions("bizarre").some((e) => e.id === "weird"));
  assert.ok(filterEmotions("surreal").some((e) => e.id === "weird"));
});

test("Weird relates to Surprised / Fun / Wonder for matching", () => {
  assert.ok(emotionAffinity("weird", "wonder") > 0);
  assert.ok(emotionAffinity("weird", "fun") > 0);
  assert.ok(emotionAffinity("weird", "awe") > 0);
  assert.equal(emotionAffinity("weird", "anger"), 0);
});

test("Weird defaults to the weird music vibe", () => {
  assert.equal(defaultMusicForEmotion("weird"), "weird");
});

test("build-57 style label fallback still shows Weird for the id", () => {
  assert.equal(emotionDisplayLabel("weird"), "Weird");
  assert.equal(photoMetaChipText({ emotion: "weird", topic: "nature" }), "Weird · Nature");
});
