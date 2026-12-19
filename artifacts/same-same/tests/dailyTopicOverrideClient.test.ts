import assert from "node:assert/strict";
import { test } from "node:test";

import {
  applyDailyTopicOverride,
  applyAutomatedDailyTopic,
  dailyTopicFor,
  resetDailyTopicOverrideForTests,
  utcDailyTopicFor,
} from "../core/dailyTopic";
import {
  fetchDailyTopicOverrideWithRetries,
  parseDailyTopicOverrideBody,
} from "../core/dailyTopicOverrideRetry";

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

test("slow server then success with no cache ends on moderator override", async () => {
  resetDailyTopicOverrideForTests();

  const at = Date.parse("2026-12-15T12:00:00Z");
  const utcId = utcDailyTopicFor(at).id;
  assert.notEqual(utcId, "christmas_holidays");
  assert.equal(dailyTopicFor(at).id, utcId);

  let attempts = 0;
  const fetchImpl = (async () => {
    attempts += 1;
    if (attempts < 3) {
      const err = new Error("AbortError");
      err.name = "AbortError";
      throw err;
    }
    return new Response(
      JSON.stringify({ overrideTopicId: "christmas_holidays", automatedTopicId: null }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  }) as typeof fetch;

  const body = await fetchDailyTopicOverrideWithRetries(
    fetchImpl,
    "https://api.example/api/config/daily-topic",
    { totalBudgetMs: 4000, attemptMs: 200, retryGapMs: 80 },
  );

  assert.equal(attempts, 3);
  assert.deepEqual(body, {
    overrideTopicId: "christmas_holidays",
    automatedTopicId: null,
  });

  applyDailyTopicOverride(body?.overrideTopicId ?? null);
  applyAutomatedDailyTopic(null);
  assert.equal(dailyTopicFor(at).id, "christmas_holidays");
});

test("parseDailyTopicOverrideBody validates topic ids", () => {
  assert.deepEqual(parseDailyTopicOverrideBody({}), {
    overrideTopicId: null,
    automatedTopicId: null,
  });
  assert.deepEqual(
    parseDailyTopicOverrideBody({ overrideTopicId: "garden", automatedTopicId: "nope" }),
    { overrideTopicId: "garden", automatedTopicId: null },
  );
});

test("fetch retries until cancelled", async () => {
  let attempts = 0;
  let cancelled = false;
  const fetchImpl = (async () => {
    attempts += 1;
    await sleep(20);
    throw new Error("offline");
  }) as typeof fetch;

  const promise = fetchDailyTopicOverrideWithRetries(
    fetchImpl,
    "https://api.example/api/config/daily-topic",
    { totalBudgetMs: 2000, attemptMs: 100, retryGapMs: 50 },
    () => cancelled,
  );
  await sleep(150);
  cancelled = true;
  const body = await promise;
  assert.equal(body, null);
  assert.ok(attempts >= 1);
});