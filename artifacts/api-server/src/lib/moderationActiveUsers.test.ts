/**
 * Active users (sign-ins, opens, uploads) — SQL shape + admin activity JSON.
 */
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));

function apiFile(...parts: string[]): string {
  const candidates = [
    path.join(here, ...parts),
    path.join(here, "..", ...parts),
  ];
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }
  return path.join(here, ...parts);
}

test("moderationActiveUsers aggregates sign-ins, opens, and uploads (7d)", () => {
  const mod = readFileSync(apiFile("lib", "moderationActiveUsers.ts"), "utf8");
  assert.match(mod, /signedInAccountsTotal/);
  assert.match(mod, /newSignInsLast7Days/);
  assert.match(mod, /uniqueAppOpenersLast7Days/);
  assert.match(mod, /uniqueUploadersLast7Days/);
  assert.match(mod, /interval '7 days'/);
  assert.match(mod, /app_opens/);
  assert.match(mod, /auth_id IS NOT NULL/);
  assert.match(mod, /viewerDisplayLabel\(/);
  assert.match(mod, /signedUpAt/);
  assert.match(mod, /appOpenCount/);
  assert.match(mod, /uploadCount/);
  assert.doesNotMatch(mod, /shortUserLabel/);
});

test("admin activity exposes activeUsersSummary and enriched users list", () => {
  const admin = readFileSync(apiFile("routes", "admin.ts"), "utf8");
  const start = admin.indexOf('router.get("/admin/activity"');
  assert.ok(start >= 0);
  const slice = admin.slice(start, start + 3500);
  assert.match(slice, /fetchModerationActiveUsers/);
  assert.match(slice, /fetchActiveUsersSummary/);
  assert.match(slice, /activeUsersSummary/);
  assert.doesNotMatch(slice, /lastPostAt/);
});

test("moderation dashboard Active users shows sign-ins, opens, uploads", () => {
  const page = readFileSync(apiFile("routes", "moderationPage.ts"), "utf8");
  assert.match(page, /activeUsersMeta/);
  assert.match(page, /signedInAccountsTotal/);
  assert.match(page, /newSignInsLast7Days/);
  assert.match(page, /uniqueAppOpenersLast7Days/);
  assert.match(page, /uniqueUploadersLast7Days/);
  assert.match(page, /Signed in/);
  assert.match(page, /Opens \(7d\)/);
  assert.match(page, /Uploads \(7d\)/);
  assert.match(page, /signedUpAt/);
  assert.match(page, /appOpenCount/);
  assert.match(page, /uploadCount/);
});

test("migration 0010 app_opens is idempotent", () => {
  const mig = readFileSync(
    path.join(here, "../../../../lib/db/migrations/0010_app_opens.sql"),
    "utf8",
  );
  assert.match(mig, /CREATE TABLE IF NOT EXISTS app_opens/);
  assert.match(mig, /app_opens_user_opened_at_idx/);
});

test("boot ensures app opens schema", () => {
  const index = readFileSync(apiFile("index.ts"), "utf8");
  assert.match(index, /ensureAppOpensSchema/);
});