import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  recordMatchPresentation,
  shortUserLabel,
  viewerDisplayLabel,
} from "./matchPresentation";

const here = path.dirname(fileURLToPath(import.meta.url));

test("recordMatchPresentation no-ops on zero/negative counts without throwing", async () => {
  await recordMatchPresentation({ photoCount: 0 });
  await recordMatchPresentation({ photoCount: -3 });
  await recordMatchPresentation({ photoCount: Number.NaN });
});

test("recordMatchPresentation swallows missing-table errors", async () => {
  // Table may be absent in unit CI — must not throw.
  await recordMatchPresentation({
    photoCount: 2,
    emotion: "joy",
    topic: "pets",
    viewerUserId: "viewer-test-id",
  });
});

test("viewerDisplayLabel never surfaces emails", () => {
  assert.equal(viewerDisplayLabel("abcdef123456", "user@example.com"), "abcdef…3456");
  assert.equal(viewerDisplayLabel("abcdef123456", "user_2abcXYZ"), "user_2abcXYZ");
  assert.equal(shortUserLabel("abcdefghijklmnop"), "abcdef…mnop");
});

test("candidates still fire-and-forget presentation with viewerUserId", () => {
  const photos = readFileSync(path.join(here, "../routes/photos.ts"), "utf8");
  assert.match(photos, /recordMatchPresentationFireAndForget/);
  const start = photos.indexOf("recordMatchPresentationFireAndForget({");
  assert.ok(start >= 0);
  const slice = photos.slice(start, start + 280);
  assert.match(slice, /viewerUserId:\s*user\.id/);
  assert.match(slice, /photoCount:\s*withPreviews\.length/);
  // Must remain fire-and-forget (no await on the call).
  assert.doesNotMatch(photos, /await recordMatchPresentationFireAndForget/);
});

test("ensureMatchingSchema creates by-user table", () => {
  const ensure = readFileSync(path.join(here, "./ensureMatchingSchema.ts"), "utf8");
  assert.match(ensure, /match_presentation_by_user/);
  assert.match(ensure, /PRIMARY KEY \(day, viewer_user_id\)/);
  assert.match(ensure, /CREATE INDEX IF NOT EXISTS match_presentation_by_user_day_idx/);
});

test("admin match-presentation returns byUser and stays moderator-gated", () => {
  const admin = readFileSync(path.join(here, "../routes/admin.ts"), "utf8");
  const start = admin.indexOf('router.get("/admin/match-presentation"');
  assert.ok(start >= 0);
  const slice = admin.slice(start, start + 900);
  assert.match(slice, /rejectIfNotModerator/);
  assert.match(slice, /getMatchPresentationByUser/);
  assert.match(slice, /byUser/);
});

test("admin activity labels posts and users with viewerDisplayLabel", () => {
  const admin = readFileSync(path.join(here, "../routes/admin.ts"), "utf8");
  const start = admin.indexOf('router.get("/admin/activity"');
  assert.ok(start >= 0);
  const slice = admin.slice(start, start + 4000);
  assert.match(slice, /rejectIfNotModerator/);
  assert.match(slice, /u\.auth_id AS auth_id/);
  assert.doesNotMatch(slice, /shortUserLabel/);
  assert.match(slice, /viewerDisplayLabel\(/);
  const labels = slice.match(/viewerDisplayLabel\(/g) ?? [];
  assert.equal(labels.length, 1, "activity posts should use viewerDisplayLabel");
  assert.match(slice, /fetchModerationActiveUsers/);
  assert.match(slice, /activeUsersSummary/);
});

test("moderation dashboard renders per-user Match + Ripples + Waves table", () => {
  const page = readFileSync(path.join(here, "../routes/moderationPage.ts"), "utf8");
  assert.match(page, /Per user · Match \+ Ripples \+ Waves/);
  assert.match(page, /byUser/);
  assert.match(page, /photosSentToday/);
  assert.match(page, /ripplesSentAllTime/);
  assert.match(page, /ripplesReceivedAllTime/);
  assert.match(page, /wavesAllTime/);
  assert.match(page, /No emails/);
});

test("migration 0005 is idempotent IF NOT EXISTS", () => {
  const mig = readFileSync(
    path.join(here, "../../../../lib/db/migrations/0005_match_presentation_by_user.sql"),
    "utf8",
  );
  assert.match(mig, /CREATE TABLE IF NOT EXISTS match_presentation_by_user/);
  assert.match(mig, /PRIMARY KEY \(day, viewer_user_id\)/);
  assert.match(mig, /CREATE INDEX IF NOT EXISTS match_presentation_by_user_day_idx/);
});
