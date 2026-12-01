/**
 * Chris: Lamp as a selectable Topic (and in the Daily pool after the
 * house/garden head — not swapped into the first 14).
 */
import assert from "node:assert/strict";
import { test } from "node:test";

import { HOUSE_GARDEN_DAILY_IDS, dailyTopicPool } from "../core/dailyTopic";
import { TOPICS, filterTopics, topicFor } from "../data/topics";

test("Lamp exists as a Topic with clear label and aliases", () => {
  const lamp = topicFor("lamp");
  assert.ok(lamp);
  assert.equal(lamp!.label, "Lamp");
  assert.ok(TOPICS.some((t) => t.id === "lamp"));
  assert.ok(lamp!.aliases.includes("lamps"));
  assert.ok(lamp!.aliases.includes("lampshade"));
});

test("type-ahead surfaces Lamp", () => {
  assert.ok(filterTopics("lamp").some((t) => t.id === "lamp"));
  assert.ok(filterTopics("lamps").some((t) => t.id === "lamp"));
  assert.ok(filterTopics("lampshade").some((t) => t.id === "lamp"));
  assert.equal(filterTopics("lamp")[0]?.id, "lamp");
});

test("Daily pool includes Lamp after the house/garden head of 14", () => {
  assert.equal(HOUSE_GARDEN_DAILY_IDS.length, 14);
  assert.ok(!HOUSE_GARDEN_DAILY_IDS.includes("lamp"));
  const pool = dailyTopicPool();
  const lampIdx = pool.findIndex((t) => t.id === "lamp");
  assert.ok(lampIdx >= 14);
  assert.deepEqual(
    pool.slice(0, 14).map((t) => t.id),
    [...HOUSE_GARDEN_DAILY_IDS],
  );
});
