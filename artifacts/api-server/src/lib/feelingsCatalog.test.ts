import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { normalizeEmotion } from "./allowedEmotions";
import { emotionCatalogLabel } from "./emotionCatalogLabel";
import { feelingsCatalogFallbackSeed } from "./feelingsCatalog";
import { setActiveFeelingIds } from "./feelingsCatalogActive";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "../../../..");

test("fallback seed includes Laughing with funny and hilarious aliases", () => {
  const laughing = feelingsCatalogFallbackSeed.find((r) => r.id === "laughing");
  assert.ok(laughing);
  assert.equal(laughing.label, "Laughing");
  assert.ok(laughing.aliases.includes("funny"));
  assert.ok(laughing.aliases.includes("hilarious"));
});

test("normalizeEmotion uses active catalog_feelings ids", () => {
  setActiveFeelingIds(["laughing", "joy"]);
  assert.equal(normalizeEmotion("laughing"), "laughing");
  assert.equal(normalizeEmotion("funny"), null);
  assert.equal(normalizeEmotion("nope"), null);
  setActiveFeelingIds([]);
  assert.equal(normalizeEmotion("laughing"), "laughing");
});

test("emotionCatalogLabel matches fallback seed", () => {
  assert.equal(emotionCatalogLabel("joy"), "Happy");
  assert.equal(emotionCatalogLabel("laughing"), "Laughing");
});

test("public feelings route and admin CRUD are wired", () => {
  const app = readFileSync(path.join(here, "../app.ts"), "utf8");
  assert.match(app, /\/api\/config\/feelings/);
  assert.match(app, /getFeelingsCatalogPublic/);

  const admin = readFileSync(path.join(here, "../routes/admin.ts"), "utf8");
  assert.match(admin, /\/admin\/catalog\/feelings/);
  assert.match(admin, /upsertCatalogFeeling/);
  assert.match(admin, /catalog-feeling-save/);

  const page = readFileSync(path.join(here, "../routes/moderationPage.ts"), "utf8");
  assert.match(page, /\/api\/config\/feelings/);
  assert.match(page, /catEmotionMusic/);

  const index = readFileSync(path.join(here, "../index.ts"), "utf8");
  assert.match(index, /refreshFeelingsCatalogActiveIds/);
});

test("migration creates catalog_feelings with seed", () => {
  const migration = readFileSync(
    path.join(repoRoot, "lib/db/migrations/0010_catalog_feelings.sql"),
    "utf8",
  );
  assert.match(migration, /CREATE TABLE IF NOT EXISTS catalog_feelings/);
  assert.match(migration, /music_key/);
  assert.match(migration, /sort_order/);
  assert.match(migration, /INSERT INTO catalog_feelings/);
  assert.match(migration, /laughing/);
  assert.match(migration, /br-ancient-pine-aqwxwgt2/);
});