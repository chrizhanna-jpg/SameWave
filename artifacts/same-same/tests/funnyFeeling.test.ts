/**
 * Chris: Funny as a selectable Feeling (laugh-out-loud, silly, comedy).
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

test("Funny exists as a Feeling with Chris capitalisation", () => {
  const funny = emotionFor("funny");
  assert.ok(funny);
  assert.equal(funny!.label, "Funny");
  assert.equal(funny!.description, "Laugh-out-loud, silly, comedy");
  assert.ok(funny!.related.includes("fun"));
  assert.ok(funny!.related.includes("joy"));
  assert.ok(funny!.aliases.includes("hilarious"));
  assert.ok(funny!.aliases.includes("amusing"));
  assert.ok(funny!.aliases.includes("comedy"));
  assert.ok(funny!.aliases.includes("lol"));
  assert.deepEqual([...funny!.aliases].sort(), [
    "amusing",
    "comedic",
    "comedy",
    "giggle",
    "hilarious",
    "humor",
    "humour",
    "joke",
    "jokes",
    "laugh",
    "laughing",
    "lol",
    "silly",
  ].sort());
  assert.ok(!funny!.aliases.some((a) => a === "a laugh"));
  assert.ok(EMOTIONS.some((e) => e.id === "funny" && e.label === "Funny"));
  const funIdx = EMOTIONS.findIndex((e) => e.id === "fun");
  assert.equal(EMOTIONS[funIdx + 1]?.id, "funny");
  const fun = emotionFor("fun");
  assert.ok(fun!.related.includes("funny"));
});

test("type-ahead surfaces Funny including amusing moved from Fun", () => {
  assert.ok(filterEmotions("funny").some((e) => e.id === "funny"));
  assert.ok(filterEmotions("hilarious").some((e) => e.id === "funny"));
  assert.ok(filterEmotions("comedy").some((e) => e.id === "funny"));
  assert.ok(filterEmotions("amusing").some((e) => e.id === "funny"));
  assert.equal(filterEmotions("amusing")[0]?.id, "funny");
});

test("Funny relates to Fun and Happy for matching", () => {
  assert.ok(emotionAffinity("funny", "fun") > 0);
  assert.ok(emotionAffinity("funny", "joy") > 0);
  assert.ok(emotionAffinity("fun", "funny") > 0);
  assert.equal(emotionAffinity("funny", "anger"), 0);
});

test("Funny defaults to the amusement music vibe", () => {
  assert.equal(defaultMusicForEmotion("funny"), "amusement");
});

test("label fallback shows Funny for the id", () => {
  assert.equal(emotionDisplayLabel("funny"), "Funny");
  assert.equal(photoMetaChipText({ emotion: "funny", topic: "nature" }), "Funny · Nature");
});