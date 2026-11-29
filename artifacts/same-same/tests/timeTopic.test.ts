/**
 * Chris: Time as a single selectable Topic covering clocks, watches, etc.
 * Daily pool only after the house/garden head of 14 — not swapped in.
 */
import assert from "node:assert/strict";
import { test } from "node:test";

import { HOUSE_GARDEN_DAILY_IDS, dailyTopicPool } from "../core/dailyTopic";
import { TOPICS, filterTopics, topicFor } from "../data/topics";

test("Time exists as one Topic with clock/watch aliases", () => {
  const time = topicFor("time");
  assert.ok(time);
  assert.equal(time!.label, "Time");
  assert.ok(TOPICS.some((t) => t.id === "time"));
  for (const alias of ["clock", "clocks", "watch", "watches", "watchs", "wristwatch", "timepiece"]) {
    assert.ok(time!.aliases.includes(alias), `missing alias ${alias}`);
  }
});

test("type-ahead surfaces Time for clock and watch queries", () => {
  assert.equal(filterTopics("time")[0]?.id, "time");
  assert.ok(filterTopics("clock").some((t) => t.id === "time"));
  assert.ok(filterTopics("clocks").some((t) => t.id === "time"));
  assert.ok(filterTopics("watch").some((t) => t.id === "time"));
  assert.ok(filterTopics("watches").some((t) => t.id === "time"));
  assert.ok(filterTopics("watchs").some((t) => t.id === "time"));
  assert.ok(filterTopics("wristwatch").some((t) => t.id === "time"));
});

test("Daily pool includes Time after the house/garden head of 14", () => {
  assert.equal(HOUSE_GARDEN_DAILY_IDS.length, 14);
  assert.ok(!HOUSE_GARDEN_DAILY_IDS.includes("time"));
  const pool = dailyTopicPool();
  const timeIdx = pool.findIndex((t) => t.id === "time");
  assert.ok(timeIdx >= 14);
  assert.deepEqual(
    pool.slice(0, 14).map((t) => t.id),
    [...HOUSE_GARDEN_DAILY_IDS],
  );
  // Lamp unchanged and still present.
  assert.ok(pool.some((t) => t.id === "lamp" && t.label === "Lamp"));
});
