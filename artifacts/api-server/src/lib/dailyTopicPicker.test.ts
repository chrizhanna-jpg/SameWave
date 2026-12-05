import assert from "node:assert/strict";
import { test } from "node:test";

import {
  isDailyTopicAutomationEnabled,
  readDailyTopicAutomationConfig,
} from "./dailyTopicAutomationConfig";
import {
  pickDailyFromUploadCounts,
  pickTopicId,
  rankCounts,
} from "./dailyTopicPicker";

test("rankCounts orders by count desc then id", () => {
  const ranked = rankCounts({ garden: 3, coffee: 5, beach: 5 });
  assert.deepEqual(
    ranked.map((e) => e.id),
    ["beach", "coffee", "garden"],
  );
});

test("pickTopicId breaks ties lexicographically", () => {
  const ranked = rankCounts({ zebra: 2, alpha: 2 });
  assert.equal(pickTopicId(ranked), "alpha");
});

test("pickTopicId swaps to close runner-up when repeating yesterday", () => {
  const ranked = rankCounts({ garden: 10, coffee: 9, beach: 3 });
  assert.equal(pickTopicId(ranked, { previousTopicId: "garden", closeRunnerUpGap: 1 }), "coffee");
  assert.equal(pickTopicId(ranked, { previousTopicId: "garden", closeRunnerUpGap: 0 }), "garden");
  assert.equal(pickTopicId(ranked, { previousTopicId: "beach", closeRunnerUpGap: 1 }), "garden");
});

test("pickDailyFromUploadCounts returns nulls when no data", () => {
  const out = pickDailyFromUploadCounts({ byTopic: {}, byFeeling: {} });
  assert.equal(out.topicId, null);
  assert.equal(out.feelingId, null);
  assert.equal(out.hasUploadData, false);
});

test("pickDailyFromUploadCounts picks top topic and feeling", () => {
  const allowed = new Set(["garden", "coffee"]);
  const feelings = new Set(["joy", "calm"]);
  const out = pickDailyFromUploadCounts({
    byTopic: { garden: 4, coffee: 2, unknown: 99 },
    byFeeling: { calm: 3, joy: 5 },
    allowedTopicIds: allowed,
    allowedFeelingIds: feelings,
  });
  assert.equal(out.topicId, "garden");
  assert.equal(out.feelingId, "joy");
  assert.equal(out.hasUploadData, true);
});

test("automation disabled flag respects env and end date", () => {
  const prevEnabled = process.env.DAILY_TOPIC_AUTOMATION_ENABLED;
  const prevUntil = process.env.DAILY_TOPIC_AUTOMATION_UNTIL;
  try {
    delete process.env.DAILY_TOPIC_AUTOMATION_ENABLED;
    delete process.env.DAILY_TOPIC_AUTOMATION_UNTIL;
    assert.equal(readDailyTopicAutomationConfig().enabled, true);
    assert.equal(isDailyTopicAutomationEnabled(), true);

    process.env.DAILY_TOPIC_AUTOMATION_ENABLED = "0";
    assert.equal(isDailyTopicAutomationEnabled(), false);

    delete process.env.DAILY_TOPIC_AUTOMATION_ENABLED;
    process.env.DAILY_TOPIC_AUTOMATION_UNTIL = "2020-01-01T00:00:00Z";
    assert.equal(isDailyTopicAutomationEnabled("2026-01-01T00:00:00Z"), false);
  } finally {
    if (prevEnabled === undefined) delete process.env.DAILY_TOPIC_AUTOMATION_ENABLED;
    else process.env.DAILY_TOPIC_AUTOMATION_ENABLED = prevEnabled;
    if (prevUntil === undefined) delete process.env.DAILY_TOPIC_AUTOMATION_UNTIL;
    else process.env.DAILY_TOPIC_AUTOMATION_UNTIL = prevUntil;
  }
});