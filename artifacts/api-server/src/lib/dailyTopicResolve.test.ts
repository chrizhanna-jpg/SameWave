import assert from "node:assert/strict";
import { test } from "node:test";

import {
  pickDailyFromUploadCounts,
  type DailyTopicPickResult,
} from "./dailyTopicPicker";
import type { DailyTopicEffectiveSource } from "./dailyTopicResolve";

function resolveEffectiveSource(input: {
  overrideTopicId: string | null;
  automationEnabled: boolean;
  pick: DailyTopicPickResult;
}): DailyTopicEffectiveSource {
  if (input.overrideTopicId) return "manual";
  if (input.automationEnabled && input.pick.hasUploadData && input.pick.topicId) {
    return "auto";
  }
  return "utc";
}

test("manual override beats automation (precedence)", () => {
  const pick = pickDailyFromUploadCounts({
    byTopic: { garden: 99 },
    byFeeling: { joy: 5 },
  });
  assert.equal(
    resolveEffectiveSource({
      overrideTopicId: "coffee",
      automationEnabled: true,
      pick,
    }),
    "manual",
  );
});

test("automation applies when override empty and data exists", () => {
  const pick = pickDailyFromUploadCounts({
    byTopic: { garden: 2 },
    byFeeling: { calm: 1 },
  });
  assert.equal(
    resolveEffectiveSource({
      overrideTopicId: null,
      automationEnabled: true,
      pick,
    }),
    "auto",
  );
});

test("UTC fallback when automation disabled or no data", () => {
  const empty = pickDailyFromUploadCounts({ byTopic: {}, byFeeling: {} });
  assert.equal(
    resolveEffectiveSource({
      overrideTopicId: null,
      automationEnabled: false,
      pick: empty,
    }),
    "utc",
  );
  assert.equal(
    resolveEffectiveSource({
      overrideTopicId: null,
      automationEnabled: true,
      pick: empty,
    }),
    "utc",
  );
});