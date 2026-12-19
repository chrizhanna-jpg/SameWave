import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { mergeAndroidLatest } from "./androidLatestOverride";
import type { ResolvedAndroidLatest } from "../androidLatest";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "../../../..");

const base: ResolvedAndroidLatest = {
  latestVersionCode: 43,
  latestVersionName: "1.3.15",
  updateMessage: "from file",
};

test("mergeAndroidLatest keeps env/file when DB version_code is null", () => {
  const merged = mergeAndroidLatest(base, {
    versionCode: null,
    versionName: "ignored",
    updateMessage: "ignored",
    updatedAt: null,
  });
  assert.deepEqual(merged, base);
});

test("mergeAndroidLatest prefers DB versionCode and optional message", () => {
  const merged = mergeAndroidLatest(base, {
    versionCode: 99,
    versionName: "2.0.0",
    updateMessage: "A new version of SameWave is ready",
    updatedAt: "2026-12-03T00:00:00.000Z",
  });
  assert.equal(merged.latestVersionCode, 99);
  assert.equal(merged.latestVersionName, "2.0.0");
  assert.equal(merged.updateMessage, "A new version of SameWave is ready");
});

test("mergeAndroidLatest keeps base message when DB message null", () => {
  const merged = mergeAndroidLatest(base, {
    versionCode: 58,
    versionName: null,
    updateMessage: null,
    updatedAt: null,
  });
  assert.equal(merged.latestVersionCode, 58);
  assert.equal(merged.latestVersionName, base.latestVersionName);
  assert.equal(merged.updateMessage, "from file");
});

test("public app-config and admin CRUD are wired", () => {
  const app = readFileSync(path.join(here, "../app.ts"), "utf8");
  assert.match(app, /resolveAndroidLatestWithOverride/);
  assert.match(app, /\/api\/public\/app-config/);
  assert.match(app, /latestVersionCode/);

  const admin = readFileSync(path.join(here, "../routes/admin.ts"), "utf8");
  assert.match(admin, /\/admin\/android-latest/);
  assert.match(admin, /setAndroidLatestOverride/);
  assert.match(admin, /clearAndroidLatestOverride/);
  assert.match(admin, /android-latest-set/);
  assert.match(admin, /android-latest-clear/);

  const page = readFileSync(path.join(here, "../routes/moderationPage.ts"), "utf8");
  assert.match(page, /Android update banner/);
  assert.match(page, /\/api\/admin\/android-latest/);
  assert.match(page, /androidLatestSave/);

  const index = readFileSync(path.join(here, "../index.ts"), "utf8");
  assert.match(index, /ensureAndroidLatestSchema/);
  assert.match(index, /ensureAppOpensSchema/);
});

test("migration and schema match singleton android_latest", () => {
  const migration = readFileSync(
    path.join(repoRoot, "lib/db/migrations/0008_android_latest.sql"),
    "utf8",
  );
  assert.match(migration, /CREATE TABLE IF NOT EXISTS android_latest/);
  assert.match(migration, /version_code/);
  assert.match(migration, /br-ancient-pine-aqwxwgt2/);
  assert.match(migration, /ON CONFLICT \(id\) DO NOTHING/);

  const schema = readFileSync(
    path.join(repoRoot, "lib/db/src/schema/androidLatest.ts"),
    "utf8",
  );
  assert.match(schema, /android_latest/);
  assert.match(schema, /versionCode/);

  const ensure = readFileSync(path.join(here, "ensureAndroidLatestSchema.ts"), "utf8");
  assert.match(ensure, /CREATE TABLE IF NOT EXISTS android_latest/);
});

test("override lib validates positive versionCode", () => {
  const src = readFileSync(path.join(here, "androidLatestOverride.ts"), "utf8");
  assert.match(src, /versionCode must be a positive integer/);
  assert.match(src, /CACHE_MS\s*=\s*20_000/);
  assert.match(src, /resolveAndroidLatestWithOverride/);
});
