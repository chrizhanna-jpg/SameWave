/**
 * Chris: Drinks and Cocktails as selectable Topics (and in the Daily pool).
 */
import assert from "node:assert/strict";
import { test } from "node:test";

import { dailyTopicPool } from "../core/dailyTopic";
import { TOPICS, filterTopics, topicFor } from "../data/topics";

test("Drinks and Cocktails exist as Topics with Chris capitalisation", () => {
  const drinks = topicFor("drinks");
  const cocktails = topicFor("cocktails");
  assert.ok(drinks);
  assert.ok(cocktails);
  assert.equal(drinks!.label, "Drinks");
  assert.equal(cocktails!.label, "Cocktails");
  assert.ok(TOPICS.some((t) => t.id === "drinks"));
  assert.ok(TOPICS.some((t) => t.id === "cocktails"));
});

test("type-ahead surfaces Drinks and Cocktails", () => {
  assert.ok(filterTopics("drink").some((t) => t.id === "drinks"));
  assert.ok(filterTopics("cocktail").some((t) => t.id === "cocktails"));
  assert.ok(filterTopics("cocktails").some((t) => t.id === "cocktails"));
});

test("Daily pool includes both after the house/garden head", () => {
  const pool = dailyTopicPool();
  const drinksIdx = pool.findIndex((t) => t.id === "drinks");
  const cocktailsIdx = pool.findIndex((t) => t.id === "cocktails");
  assert.ok(drinksIdx >= 14);
  assert.ok(cocktailsIdx >= 14);
});
