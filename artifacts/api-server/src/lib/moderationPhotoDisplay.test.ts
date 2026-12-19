/**
 * Moderation dashboard photo thumbs + Ripple/Wave tags (display-only).
 */
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  echoRowTagsPhoto,
  emptyPhotoEchoTags,
} from "./moderationEchoTagRules";

const here = path.dirname(fileURLToPath(import.meta.url));

function apiServerFile(...parts: string[]): string {
  const candidates = [
    path.join(here, ...parts),
    path.join(here, "src", ...parts),
    path.join(here, "..", ...parts),
    path.join(here, "..", "src", ...parts),
  ];
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }
  return path.join(here, "src", ...parts);
}

test("echoRowTagsPhoto marks pending inbox as In Ripple only", () => {
  assert.deepEqual(
    echoRowTagsPhoto("pending", "user_a", null),
    { inRipple: true, inWave: false },
  );
  assert.deepEqual(
    echoRowTagsPhoto("pending", null, null),
    emptyPhotoEchoTags(),
  );
});

test("echoRowTagsPhoto marks mutual echo as In Wave only", () => {
  const at = new Date();
  assert.deepEqual(
    echoRowTagsPhoto("mutual", null, at),
    { inRipple: false, inWave: true },
  );
  assert.deepEqual(
    echoRowTagsPhoto("pending", "user_a", at),
    { inRipple: false, inWave: true },
  );
});

test("admin routes and moderation UI wire photo thumbs and echo tags", () => {
  const admin = readFileSync(apiServerFile("routes", "admin.ts"), "utf8");
  assert.match(admin, /\/admin\/photos\/:id\/thumb/);
  assert.match(admin, /\/admin\/photo-echo-tags/);
  assert.match(admin, /\/admin\/photo-echo-matches/);
  assert.match(admin, /batchPhotoEchoTags/);
  assert.match(admin, /batchPhotoEchoMatches/);
  assert.match(admin, /listModerationUploadsByUserIds/);
  assert.match(admin, /thumbAvailable/);

  const display = readFileSync(apiServerFile("lib", "moderationPhotoDisplay.ts"), "utf8");
  assert.match(display, /state = 'pending'/);
  assert.match(display, /pending_from_user_id IS NOT NULL/);
  assert.match(display, /state = 'mutual'/);
  assert.match(display, /mutual_at IS NOT NULL/);
  assert.match(display, /batchPhotoEchoMatches/);
  assert.match(display, /photo_low_id/);

  const page = readFileSync(apiServerFile("routes", "moderationPage.ts"), "utf8");
  assert.match(page, /\/api\/admin\/photos\//);
  assert.match(page, /photo-echo-tags/);
  assert.match(page, /photo-echo-matches/);
  assert.match(page, /toggleMatchRanking/);
  assert.match(page, /matchRankingPanel/);
  assert.match(page, /data-user-thumbs/);
  assert.match(page, /echoPartnerModal/);
  assert.match(page, /mod-echo-tag-btn/);
  assert.match(page, /loading="lazy"/);
  assert.match(page, /newPostsMore/);
  assert.match(page, /data-user-more/);
  assert.match(page, /mod-thumb/);
  assert.match(page, /lastUploadSummary/);
  assert.match(page, /modPhotoLightbox/);
  assert.match(page, /openModPhotoLightbox/);
  assert.match(page, /closeModPhotoLightbox/);
  assert.match(page, /onDashboardThumbClick/);
  assert.match(page, /\.mod-thumb[\s\S]*cursor:\s*pointer/);
  assert.match(page, /reported-thumb[\s\S]*cursor:\s*pointer/);
  assert.match(page, /modPhotoLightboxClose/);
  assert.match(page, /e\.key !== "Escape"/);
});