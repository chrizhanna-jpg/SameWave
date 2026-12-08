import assert from "node:assert/strict";
import { test } from "node:test";

import {
  HOUSE_GARDEN_DAILY_IDS,
  applyAutomatedDailyTopic,
  applyDailyTopicOverride,
  dailyTopicFor,
  dailyTopicPool,
  isSameUtcDay,
  isTodaysDailyTopic,
  resetDailyTopicOverrideForTests,
  utcDailyTopicFor,
  utcDateKey,
  utcDayIndex,
} from "../core/dailyTopic";
import { combinedMatchScore, MATCH_WEIGHTS, sameDayTopicMatch } from "../core/matchScore";
import { selectReachTargets } from "../core/reach";
import type { Candidate } from "../core/types";
import { TOPICS } from "../data/topics";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");

test("Daily topic pool skips awkward prompts and stays inside TOPICS", () => {
  const pool = dailyTopicPool();
  assert.ok(pool.length >= 40);
  assert.ok(pool.length <= TOPICS.length);
  assert.ok(!pool.some((t) => t.id === "selfie"));
  assert.ok(!pool.some((t) => t.id === "chores"));
  assert.ok(pool.some((t) => t.id === "coffee"));
  assert.ok(pool.some((t) => t.id === "holiday"));
});

test("Daily pool leads with Chris house/garden fourteen in order", () => {
  const pool = dailyTopicPool();
  assert.equal(HOUSE_GARDEN_DAILY_IDS.length, 14);
  const head = pool.slice(0, 14).map((t) => t.id);
  assert.deepEqual(head, [...HOUSE_GARDEN_DAILY_IDS]);
  assert.equal(pool[0]!.label, "Kitchen light");
  assert.equal(pool[13]!.label, "Evening lamp");
  // No duplicate ids after the head.
  const ids = pool.map((t) => t.id);
  assert.equal(ids.length, new Set(ids).size);
  // Drinks / Cocktails sit in the pool after the house/garden head.
  assert.ok(pool.some((t) => t.id === "drinks" && t.label === "Drinks"));
  assert.ok(pool.some((t) => t.id === "cocktails" && t.label === "Cocktails"));
  assert.ok(pool.findIndex((t) => t.id === "drinks") >= 14);
  assert.ok(pool.findIndex((t) => t.id === "cocktails") >= 14);
});

test("the same UTC calendar day always yields the same Daily topic", () => {
  resetDailyTopicOverrideForTests();
  const morning = Date.parse("2026-11-21T01:15:00Z");
  const evening = Date.parse("2026-11-21T23:50:00Z");
  const next = Date.parse("2026-11-22T00:00:01Z");
  assert.equal(utcDateKey(morning), "2026-11-21");
  assert.equal(dailyTopicFor(morning).id, dailyTopicFor(evening).id);
  assert.notEqual(dailyTopicFor(morning).id, dailyTopicFor(next).id);
  assert.equal(utcDayIndex(next), utcDayIndex(morning) + 1);
  assert.ok(isTodaysDailyTopic(dailyTopicFor(morning).id, morning));
  assert.equal(isTodaysDailyTopic("nope", morning), false);
});

test("upload automation topic beats UTC when override is empty", () => {
  resetDailyTopicOverrideForTests();
  const at = Date.parse("2026-11-21T12:00:00Z");
  const utc = utcDailyTopicFor(at);
  applyAutomatedDailyTopic("garden");
  assert.equal(dailyTopicFor(at).id, "garden");
  assert.notEqual(dailyTopicFor(at).id, utc.id);
  applyAutomatedDailyTopic(null);
  assert.equal(dailyTopicFor(at).id, utc.id);
});

test("moderator override beats UTC rotation; unknown/null fall back", () => {
  resetDailyTopicOverrideForTests();
  const at = Date.parse("2026-11-21T12:00:00Z");
  const utc = utcDailyTopicFor(at);
  applyAutomatedDailyTopic("coffee");
  applyDailyTopicOverride("garden");
  assert.equal(dailyTopicFor(at).id, "garden");
  assert.equal(dailyTopicFor(at).label, "Garden");
  assert.ok(isTodaysDailyTopic("garden", at));
  assert.equal(isTodaysDailyTopic(utc.id, at), utc.id === "garden");

  applyDailyTopicOverride("not-a-real-topic");
  assert.equal(dailyTopicFor(at).id, "coffee");

  applyDailyTopicOverride(null);
  assert.equal(dailyTopicFor(at).id, "coffee");

  applyAutomatedDailyTopic(null);
  assert.equal(dailyTopicFor(at).id, utc.id);
  resetDailyTopicOverrideForTests();
});

test("Home / Match / Compose fetch daily-topic override with short timeout", () => {
  const client = readFileSync(
    path.join(root, "core/dailyTopicOverrideClient.ts"),
    "utf8",
  );
  assert.match(client, /\/api\/config\/daily-topic/);
  assert.match(client, /FETCH_MS\s*=\s*12_000/);
  assert.match(client, /samewave\.dailyTopicOverride\.v2/);
  assert.match(client, /applyDailyTopicOverride/);
  assert.match(client, /applyAutomatedDailyTopic/);
  assert.match(client, /automatedTopicId/);

  const home = readFileSync(path.join(root, "app/(tabs)/home.tsx"), "utf8");
  assert.match(home, /readCachedDailyTopicOverride/);
  assert.match(home, /useFocusEffect/);
  assert.match(home, /fetchDailyTopicOverride/);
  assert.match(home, /label="Capture today's topic"/);
  assert.doesNotMatch(home, /label="Topical moment"/);

  const compose = readFileSync(path.join(root, "components/ComposeRipple.tsx"), "utf8");
  assert.match(compose, /fetchDailyTopicOverride/);

  const match = readFileSync(path.join(root, "app/match.tsx"), "utf8");
  assert.match(match, /fetchDailyTopicOverride/);

  const deck = readFileSync(path.join(root, "core/matchDeck.ts"), "utf8");
  assert.match(deck, /preserve server order|no client re-rank/i);
});

test("same-day same-Topic peers outrank ordinary Topic matches", () => {
  const mine = { emotion: "calm", topic: "coffee", at: "2026-11-21T10:00:00Z" };
  const peer = { emotion: "sad", topic: "coffee", at: "2026-11-21T18:00:00Z" };
  const otherDay = { emotion: "calm", topic: "coffee", at: "2026-11-20T18:00:00Z" };
  assert.equal(sameDayTopicMatch(mine, peer), true);
  assert.equal(sameDayTopicMatch(mine, otherDay), false);
  assert.ok(isSameUtcDay(mine.at, peer.at));

  const daily = combinedMatchScore(8, mine, peer);
  const plain = combinedMatchScore(30, mine, otherDay);
  assert.ok(daily > plain);
  assert.ok(daily >= MATCH_WEIGHTS.sameDayTopic);
});

test("reach prefers a same-day Daily topic peer even with a lower server score", () => {
  const candidates: Candidate[] = [
    {
      id: "old-coffee",
      score: 28,
      uri: "/api/photos/old/image",
      createdAt: "2026-11-10T12:00:00Z",
      theme: "coffee",
      emotion: "joy",
    },
    {
      id: "today-coffee",
      score: 6,
      uri: "/api/photos/today/image",
      createdAt: "2026-11-21T15:00:00Z",
      theme: "coffee",
      emotion: "calm",
    },
    {
      id: "today-other",
      score: 40,
      uri: "/api/photos/other/image",
      createdAt: "2026-11-21T16:00:00Z",
      theme: "nature",
      emotion: "calm",
    },
  ];
  const picked = selectReachTargets(candidates, {
    minScore: 10,
    limit: 1,
    alreadyOffered: [],
    emotion: "calm",
    topic: "coffee",
    sentAt: "2026-11-21T12:00:00Z",
    relaxMinScoreForSameDayTopic: true,
  });
  assert.deepEqual(
    picked.map((c) => c.id),
    ["today-coffee"],
  );
});
