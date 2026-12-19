/**
 * Moderation dashboard uploader totals (read-only SQL + UI copy).
 */
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { formatUsersPostedLine } from "./moderationUploadSummaryFormat";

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

test("formatUsersPostedLine pluralizes users and photos", () => {
  assert.equal(formatUsersPostedLine(1, 1), "1 user posted 1 photo");
  assert.equal(formatUsersPostedLine(12, 47), "12 users posted 47 photos");
  assert.equal(formatUsersPostedLine(0, 0), "0 users posted 0 photos");
});

test("activity API and moderation UI expose uploadSummary totals", () => {
  const summary = readFileSync(
    apiServerFile("lib", "moderationUploadSummary.ts"),
    "utf8",
  );
  assert.match(summary, /count\(DISTINCT p\.user_id\)/);
  assert.match(summary, /interval '30 minutes'/);
  assert.match(summary, /interval '1 hour'/);

  const admin = readFileSync(apiServerFile("routes", "admin.ts"), "utf8");
  assert.match(admin, /fetchModerationUploadSummary/);
  assert.match(admin, /uploadSummary/);
  assert.match(admin, /activeUsersSummary/);

  const page = readFileSync(apiServerFile("routes", "moderationPage.ts"), "utf8");
  assert.match(page, /lastUploadSummary/);
  assert.match(page, /formatUsersPosted/);
  assert.match(page, /All time:/);
  assert.match(page, /mod-thumb/);
});