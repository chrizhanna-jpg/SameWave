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
import { vibeFor } from "../core/vibes";
import { VIBES } from "../data/vibes";

test("Beautiful exists as a Feeling with Chris capitalisation", () => {
  const beautiful = emotionFor("beautiful");
  assert.ok(beautiful);
  assert.equal(beautiful!.label, "Beautiful");
  assert.equal(beautiful!.description, "Moved by something lovely you noticed");
  assert.ok(beautiful!.related.includes("awe"));
  assert.ok(beautiful!.aliases.includes("lovely"));
  assert.ok(EMOTIONS.some((e) => e.id === "beautiful" && e.label === "Beautiful"));
  const aweIdx = EMOTIONS.findIndex((e) => e.id === "awe");
  assert.equal(EMOTIONS[aweIdx + 1]?.id, "beautiful");
});

test("Beautiful has its own music vibe with clips", () => {
  const vibe = vibeFor("beautiful");
  assert.ok(vibe);
  assert.equal(vibe!.label, "Beautiful");
  assert.ok((vibe!.clips.length ?? 0) > 0);
  assert.ok(VIBES.some((v) => v.id === "beautiful"));
});

test("type-ahead surfaces Beautiful", () => {
  assert.ok(filterEmotions("beautiful").some((e) => e.id === "beautiful"));
  assert.ok(filterEmotions("gorgeous").some((e) => e.id === "beautiful"));
});

test("Beautiful relates to Wonder for matching", () => {
  assert.ok(emotionAffinity("beautiful", "awe") > 0);
  assert.ok(emotionAffinity("beautiful", "love") > 0);
  assert.equal(emotionAffinity("beautiful", "anger"), 0);
});

test("Beautiful defaults to the beautiful music vibe", () => {
  assert.equal(defaultMusicForEmotion("beautiful"), "beautiful");
});

test("label fallback shows Beautiful for the id", () => {
  assert.equal(emotionDisplayLabel("beautiful"), "Beautiful");
  assert.equal(photoMetaChipText({ emotion: "beautiful", topic: "nature" }), "Beautiful · Nature");
});