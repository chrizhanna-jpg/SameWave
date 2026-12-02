import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { isValidCatalogId } from "./presetCatalog";
import { normalizeEmotion } from "./allowedEmotions";
import {
  peekActiveExtraEmotionIds,
  setActiveExtraEmotions,
} from "./presetCatalogActive";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "../../../..");

test("isValidCatalogId accepts lowercase ids", () => {
  assert.equal(isValidCatalogId("newborn"), true);
  assert.equal(isValidCatalogId("delighted"), true);
  assert.equal(isValidCatalogId("a"), false);
  assert.equal(isValidCatalogId("Newborn"), false);
  assert.equal(isValidCatalogId("new-born"), false);
  assert.equal(isValidCatalogId(""), false);
});

test("normalizeEmotion accepts active catalog extras", () => {
  setActiveExtraEmotions(["delighted"]);
  assert.equal(normalizeEmotion("delighted"), "delighted");
  assert.equal(normalizeEmotion("DELIGHTED"), "delighted");
  assert.equal(normalizeEmotion("chilling"), null);
  assert.ok(peekActiveExtraEmotionIds().has("delighted"));
  setActiveExtraEmotions([]);
  assert.equal(normalizeEmotion("delighted"), null);
});

test("public catalog route and admin CRUD are wired", () => {
  const app = readFileSync(path.join(here, "../app.ts"), "utf8");
  assert.match(app, /\/api\/config\/catalog/);
  assert.match(app, /getPresetCatalogPublic/);

  const admin = readFileSync(path.join(here, "../routes/admin.ts"), "utf8");
  assert.match(admin, /\/admin\/catalog/);
  assert.match(admin, /upsertCatalogTopic/);
  assert.match(admin, /upsertCatalogEmotion/);
  assert.match(admin, /catalog-topic-save/);
  assert.match(admin, /catalog-emotion-save/);

  const page = readFileSync(path.join(here, "../routes/moderationPage.ts"), "utf8");
  assert.match(page, /Extra Topics/);
  assert.match(page, /\/api\/admin\/catalog/);
  assert.match(page, /catTopicSave/);

  const index = readFileSync(path.join(here, "../index.ts"), "utf8");
  assert.match(index, /ensurePresetCatalogSchema/);
  assert.match(index, /refreshPresetCatalogActiveIds/);
});

test("migration creates catalog_topics and catalog_emotions without seed", () => {
  const migration = readFileSync(
    path.join(repoRoot, "lib/db/migrations/0007_preset_catalog.sql"),
    "utf8",
  );
  assert.match(migration, /CREATE TABLE IF NOT EXISTS catalog_topics/);
  assert.match(migration, /CREATE TABLE IF NOT EXISTS catalog_emotions/);
  assert.match(migration, /No seed/);
  assert.doesNotMatch(migration, /INSERT INTO catalog_topics/);
  assert.doesNotMatch(migration, /INSERT INTO catalog_emotions/);
});

test("daily topic override accepts catalog extras via active set", () => {
  const src = readFileSync(path.join(here, "dailyTopicOverride.ts"), "utf8");
  assert.match(src, /peekActiveExtraTopicIds/);
  assert.match(src, /getPresetCatalogPublic/);
});
