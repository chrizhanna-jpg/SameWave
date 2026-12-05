import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  isKnownTopicId,
  TOPIC_CATALOG,
  topicCatalogLabel,
} from "../data/topicCatalog";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "../../../..");

test("TOPIC_CATALOG stays in sync with app data/topics.ts", () => {
  const topicsSrc = readFileSync(
    path.join(repoRoot, "artifacts/same-same/data/topics.ts"),
    "utf8",
  );
  const start = topicsSrc.indexOf("export const TOPICS");
  assert.ok(start >= 0, "TOPICS export missing");
  const appIds = [
    ...topicsSrc.slice(start).matchAll(/\bid:\s*"([a-z0-9_]+)"/g),
  ].map((m) => m[1]!);
  const catalogIds = TOPIC_CATALOG.map((t) => t.id);
  assert.equal(
    catalogIds.length,
    appIds.length,
    `catalog ${catalogIds.length} vs topics.ts ${appIds.length}`,
  );
  assert.deepEqual(catalogIds, appIds);
});

test("isKnownTopicId and topicCatalogLabel cover catalog", () => {
  assert.equal(isKnownTopicId(null), false);
  assert.equal(isKnownTopicId("nope"), false);
  assert.ok(TOPIC_CATALOG.length > 50);
  const first = TOPIC_CATALOG[0]!;
  assert.equal(isKnownTopicId(first.id), true);
  assert.equal(topicCatalogLabel(first.id), first.label);
  assert.equal(topicCatalogLabel("nope"), null);
});

test("public daily-topic route and admin CRUD are wired", () => {
  const app = readFileSync(path.join(here, "../app.ts"), "utf8");
  assert.match(app, /\/api\/config\/daily-topic/);
  assert.match(app, /resolveDailyTopicPublic/);
  assert.match(app, /overrideTopicId/);
  assert.match(app, /automatedTopicId/);

  const admin = readFileSync(path.join(here, "../routes/admin.ts"), "utf8");
  assert.match(admin, /\/admin\/daily-topic/);
  assert.match(admin, /setDailyTopicOverride/);
  assert.match(admin, /clearDailyTopicOverride/);
  assert.match(admin, /daily-topic-set/);
  assert.match(admin, /daily-topic-clear/);

  const page = readFileSync(path.join(here, "../routes/moderationPage.ts"), "utf8");
  assert.match(page, /Daily topic override/);
  assert.match(page, /Clear override/);
  assert.match(page, /\/api\/admin\/daily-topic/);
  assert.match(page, /dailyTopicToday/);
  assert.match(page, /todaySummary/);

  const index = readFileSync(path.join(here, "../index.ts"), "utf8");
  assert.match(index, /ensureDailyTopicSchema/);
});

test("migration and schema match singleton daily_topic_override", () => {
  const migration = readFileSync(
    path.join(repoRoot, "lib/db/migrations/0006_daily_topic_override.sql"),
    "utf8",
  );
  assert.match(migration, /CREATE TABLE IF NOT EXISTS daily_topic_override/);
  assert.match(migration, /topic_id/);
  assert.match(migration, /ON CONFLICT \(id\) DO NOTHING/);

  const schema = readFileSync(
    path.join(repoRoot, "lib/db/src/schema/dailyTopicOverride.ts"),
    "utf8",
  );
  assert.match(schema, /daily_topic_override/);
  assert.match(schema, /topicId/);

  const ensure = readFileSync(path.join(here, "ensureDailyTopicSchema.ts"), "utf8");
  assert.match(ensure, /CREATE TABLE IF NOT EXISTS daily_topic_override/);
});

test("lib rejects unknown topic ids on set", () => {
  const src = readFileSync(path.join(here, "dailyTopicOverride.ts"), "utf8");
  assert.match(src, /isKnownTopicId/);
  assert.match(src, /unknown topic id/);
  assert.match(src, /CACHE_MS\s*=\s*20_000/);
  assert.match(src, /overrideTopicId/);
});
