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

test("Curious exists as a Feeling with Chris capitalisation", () => {
  const curious = emotionFor("curious");
  assert.ok(curious);
  assert.equal(curious!.label, "Curious");
  assert.equal(curious!.description, "Wanting to look closer or understand more");
  assert.ok(curious!.related.includes("awe"));
  assert.ok(curious!.aliases.includes("inquisitive"));
  assert.ok(EMOTIONS.some((e) => e.id === "curious" && e.label === "Curious"));
  const aweIdx = EMOTIONS.findIndex((e) => e.id === "awe");
  assert.equal(EMOTIONS[aweIdx + 2]?.id, "curious");
});

test("type-ahead surfaces Curious", () => {
  assert.ok(filterEmotions("curious").some((e) => e.id === "curious"));
  assert.ok(filterEmotions("intrigued").some((e) => e.id === "curious"));
});

test("Curious relates to Wonder / Surprised for matching", () => {
  assert.ok(emotionAffinity("curious", "awe") > 0);
  assert.ok(emotionAffinity("curious", "wonder") > 0);
  assert.equal(emotionAffinity("curious", "anger"), 0);
});

test("Curious defaults to fascinated music vibe", () => {
  assert.equal(defaultMusicForEmotion("curious"), "fascinated");
});

test("label fallback shows Curious for the id", () => {
  assert.equal(emotionDisplayLabel("curious"), "Curious");
  assert.equal(photoMetaChipText({ emotion: "curious", topic: "nature" }), "Curious · Nature");
});