import assert from "node:assert/strict";
import { test } from "node:test";

import { TOPICS, filterTopics, topicFor } from "../data/topics";

test("Christmas & holidays topic is in the catalog", () => {
  const topic = topicFor("christmas_holidays");
  assert.ok(topic);
  assert.equal(topic!.label, "Christmas & holidays");
  assert.equal(
    topic!.description,
    "Festive season and religious or cultural holidays",
  );
  assert.ok(topic!.aliases.includes("christmas"));
  assert.ok(TOPICS.some((t) => t.id === "christmas_holidays"));
});

test("typing christmas ranks Christmas & holidays before vacation Holiday", () => {
  assert.equal(filterTopics("christmas")[0]?.id, "christmas_holidays");
  assert.ok(filterTopics("xmas").some((t) => t.id === "christmas_holidays"));
  assert.ok(filterTopics("hanukkah").some((t) => t.id === "christmas_holidays"));
  const hits = filterTopics("christmas");
  const holidayIdx = hits.findIndex((t) => t.id === "holiday");
  const christmasIdx = hits.findIndex((t) => t.id === "christmas_holidays");
  assert.ok(christmasIdx >= 0);
  if (holidayIdx >= 0) {
    assert.ok(christmasIdx < holidayIdx, "christmas_holidays should rank above vacation holiday");
  }
});

test("server topic catalog stays aligned with app TOPICS", async () => {
  const { TOPIC_CATALOG, isKnownTopicId } = await import(
    "../../api-server/src/data/topicCatalog.ts"
  );
  assert.deepEqual(
    TOPIC_CATALOG.map((t) => t.id),
    TOPICS.map((t) => t.id),
  );
  assert.equal(isKnownTopicId("christmas_holidays"), true);
});