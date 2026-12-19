import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  defaultTopicPushCopy,
  topicPushSentRecently,
  validateTopicPushPayload,
} from "./topicPushCopy.ts";
import {
  chunkExpoPushMessages,
  EXPO_PUSH_MAX_MESSAGES_PER_REQUEST,
} from "./pushMessages.ts";
import {
  listRecentTopicPushSends,
  recordTopicPushSend,
  resetTopicPushRecentForTests,
} from "./topicPushRecent.ts";
import { utcDailyTopicFor, utcDayIndex } from "./utcDailyTopic.ts";

const here = path.dirname(fileURLToPath(import.meta.url));

test("defaultTopicPushCopy uses engaging title and body", () => {
  const copy = defaultTopicPushCopy("Kitchen light");
  assert.match(copy.title, /Today's topic: Kitchen light/);
  assert.match(copy.body, /fresh SameWave topic is live/i);
  assert.ok(copy.title.length <= 80);
  assert.ok(copy.body.length <= 200);
});

test("validateTopicPushPayload trims and enforces limits", () => {
  assert.equal(validateTopicPushPayload(null).ok, false);
  assert.equal(validateTopicPushPayload({ title: "", body: "x" }).ok, false);
  assert.equal(validateTopicPushPayload({ title: "  hi ", body: "  " }).ok, false);

  const ok = validateTopicPushPayload({ title: "  Title ", body: " Body " });
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.title, "Title");
    assert.equal(ok.body, "Body");
  }

  const longTitle = "x".repeat(81);
  assert.equal(validateTopicPushPayload({ title: longTitle, body: "ok" }).ok, false);
  const longBody = "y".repeat(201);
  assert.equal(validateTopicPushPayload({ title: "ok", body: longBody }).ok, false);
});

test("topicPushSentRecently detects sends within ten minutes", () => {
  const now = Date.parse("2026-12-19T12:00:00Z");
  assert.equal(
    topicPushSentRecently("2026-12-19T11:55:00Z", 10 * 60 * 1000, now),
    true,
  );
  assert.equal(
    topicPushSentRecently("2026-12-19T11:49:00Z", 10 * 60 * 1000, now),
    false,
  );
  assert.equal(topicPushSentRecently(null, 10 * 60 * 1000, now), false);
});

test("chunkExpoPushMessages splits at 100 Expo messages per batch", () => {
  const messages = Array.from({ length: 250 }, (_, i) => ({ to: `t${i}` }));
  const batches = chunkExpoPushMessages(messages);
  assert.equal(EXPO_PUSH_MAX_MESSAGES_PER_REQUEST, 100);
  assert.equal(batches.length, 3);
  assert.equal(batches[0]!.length, 100);
  assert.equal(batches[1]!.length, 100);
  assert.equal(batches[2]!.length, 50);
});

test("topic push recent sends keeps last ten entries", () => {
  resetTopicPushRecentForTests();
  for (let i = 0; i < 12; i++) {
    recordTopicPushSend({
      sentAt: new Date(i).toISOString(),
      title: `t${i}`,
      body: "b",
      topicLabel: "L",
      tokenCount: i,
      userCount: 1,
    });
  }
  const list = listRecentTopicPushSends();
  assert.equal(list.length, 10);
  assert.equal(list[0]!.title, "t11");
  resetTopicPushRecentForTests();
});

test("utcDailyTopicFor is stable within a UTC day", () => {
  const morning = Date.parse("2026-11-21T01:15:00Z");
  const evening = Date.parse("2026-11-21T23:50:00Z");
  assert.equal(utcDailyTopicFor(morning).id, utcDailyTopicFor(evening).id);
  assert.notEqual(
    utcDailyTopicFor(morning).id,
    utcDailyTopicFor(Date.parse("2026-11-22T00:00:01Z")).id,
  );
  assert.ok(utcDayIndex(morning) >= 0);
});

test("moderation push routes and dashboard are wired", () => {
  const moderation = readFileSync(path.join(here, "../routes/moderation.ts"), "utf8");
  assert.match(moderation, /rejectIfNotModerator/);
  assert.match(moderation, /\/moderation\/push\/topic-status/);
  assert.match(moderation, /\/moderation\/push\/topic/);
  assert.match(moderation, /daily_topic/);
  assert.match(moderation, /broadcastAndroidPush/);

  const app = readFileSync(path.join(here, "../app.ts"), "utf8");
  assert.match(app, /moderationPushRouter/);

  const push = readFileSync(path.join(here, "push.ts"), "utf8");
  assert.match(push, /chunkExpoPushMessages/);
  assert.match(push, /broadcastAndroidPush/);

  const page = readFileSync(path.join(here, "../routes/moderationPage.ts"), "utf8");
  assert.match(page, /Send Today/);
  assert.match(page, /topicPushSend/);
  assert.match(page, /\/api\/moderation\/push\/topic-status/);
  assert.match(page, /topicPushPreviewTitle/);
});