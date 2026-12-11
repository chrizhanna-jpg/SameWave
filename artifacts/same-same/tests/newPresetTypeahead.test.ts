/**
 * Type-ahead synonyms for feelings and Topics added on PR #90.
 */
import assert from "node:assert/strict";
import { test } from "node:test";

import { filterEmotions } from "../data/emotions";
import { filterTopics } from "../data/topics";
import { vibeFor } from "../core/vibes";

function expectEmotion(query: string, id: string) {
  assert.ok(
    filterEmotions(query).some((e) => e.id === id),
    `filterEmotions(${JSON.stringify(query)}) should include ${id}`,
  );
}

function expectTopic(query: string, id: string) {
  assert.ok(
    filterTopics(query).some((t) => t.id === id),
    `filterTopics(${JSON.stringify(query)}) should include ${id}`,
  );
}

test("new feelings surface synonym type-ahead", () => {
  expectEmotion("intrigued", "curious");
  expectEmotion("interesting", "curious");
  expectEmotion("wondering", "curious");
  expectEmotion("lovely", "beautiful");
  expectEmotion("gorgeous", "beautiful");
  expectEmotion("stunning", "beautiful");
  expectEmotion("pretty", "beautiful");
  expectEmotion("odd", "weird");
  expectEmotion("strange", "weird");
  expectEmotion("bizarre", "weird");
  expectEmotion("quirky", "weird");
  expectEmotion("hilarious", "laughing");
  expectEmotion("funny", "laughing");
});

test("Weird has a dedicated music vibe in the library", () => {
  assert.ok(vibeFor("weird"));
  assert.equal(vibeFor("weird")!.clips.length, 4);
});

test("new Topics surface synonym type-ahead", () => {
  expectTopic("novel", "books");
  expectTopic("bookshop", "books");
  expectTopic("reading a book", "books");
  expectTopic("robin", "birds");
  expectTopic("garden bird", "birds");
  expectTopic("seagull", "birds");
  expectTopic("owl", "birds");
  expectTopic("puppy", "dogs");
  expectTopic("pup", "dogs");
  expectTopic("kitten", "cats");
  expectTopic("bunny", "rabbits");
  expectTopic("goldfish", "fish");
  expectTopic("aquarium", "fish");
  expectTopic("pony", "horses");
});