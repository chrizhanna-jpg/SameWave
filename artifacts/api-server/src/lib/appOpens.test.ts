/**
 * App open tracking: schema boot, cooldown dedupe, admin activity shape.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const databaseUrl = process.env.DATABASE_URL?.trim() ?? "";

function apiServerFile(...parts: string[]): string {
  const candidates = [
    path.join(here, ...parts),
    path.join(here, "..", ...parts),
    path.join(here, "..", "src", ...parts),
  ];
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }
  return path.join(here, "..", ...parts);
}

test("APP_OPEN_COOLDOWN_MINUTES is within 15–30 minutes", () => {
  const src = readFileSync(path.join(here, "recordAppOpen.ts"), "utf8");
  const match = src.match(/APP_OPEN_COOLDOWN_MINUTES = (\d+)/);
  assert.ok(match);
  const minutes = Number(match[1]);
  assert.ok(minutes >= 15 && minutes <= 30);
});

test("ensureAppOpensSchema and migration are idempotent IF NOT EXISTS", () => {
  const ensure = readFileSync(
    path.join(here, "ensureAppOpensSchema.ts"),
    "utf8",
  );
  assert.match(ensure, /CREATE TABLE IF NOT EXISTS app_opens/);
  assert.match(ensure, /app_opens_user_opened_at_idx/);

  const mig = readFileSync(
    path.join(here, "../../../../lib/db/migrations/0010_app_opens.sql"),
    "utf8",
  );
  assert.match(mig, /CREATE TABLE IF NOT EXISTS app_opens/);
});

test("authenticated API router mounts app-open tracking middleware", () => {
  const routes = readFileSync(apiServerFile("routes", "index.ts"), "utf8");
  assert.match(routes, /appOpenTrackingMiddleware/);
  const middleware = readFileSync(
    apiServerFile("middlewares", "appOpenTrackingMiddleware.ts"),
    "utf8",
  );
  assert.match(middleware, /recordAppOpenBestEffort/);
  assert.match(middleware, /SKIP_PREFIXES/);
  assert.match(middleware, /\/admin/);
});

test("GET /api/admin/activity includes app opens and 7-day summary", () => {
  const admin = readFileSync(apiServerFile("routes", "admin.ts"), "utf8");
  const start = admin.indexOf('router.get("/admin/activity"');
  assert.ok(start >= 0);
  const slice = admin.slice(start, start + 5500);
  assert.match(slice, /open_stats/);
  assert.match(slice, /open_count/);
  assert.match(slice, /distinctAppOpeners7d/);
  assert.match(slice, /distinctUploaders7d/);
  assert.match(slice, /FULL OUTER JOIN/);
  assert.match(slice, /viewerDisplayLabel\(/);

  const page = readFileSync(apiServerFile("routes", "moderationPage.ts"), "utf8");
  assert.match(page, /distinctAppOpeners7d/);
  assert.match(page, /openCount/);
});

test("recordAppOpen dedupes within cooldown window", async (t) => {
  if (!databaseUrl) {
    t.skip("DATABASE_URL unset — set to Neon test branch or local");
    return;
  }
  if (/prod|production/i.test(databaseUrl) && !/ancient-pine|localhost|127\.0\.0\.1/i.test(databaseUrl)) {
    t.skip("Refusing DATABASE_URL that looks like production");
    return;
  }

  const { resetAppOpensSchemaEnsuredForTests } = await import(
    "./ensureAppOpensSchema.ts"
  );
  const { recordAppOpen } = await import("./recordAppOpen.ts");
  const { ensureAppOpensSchema } = await import("./ensureAppOpensSchema.ts");
  const { db, appOpensTable, usersTable } = await import("@workspace/db");
  const { count, eq } = await import("drizzle-orm");

  resetAppOpensSchemaEnsuredForTests();
  const authId = `user_test_app_open_${randomUUID().replace(/-/g, "").slice(0, 14)}`;
  const [user] = await db
    .insert(usersTable)
    .values({ authId, deviceId: null, countryCode: "US" })
    .returning({ id: usersTable.id });
  assert.ok(user?.id);

  t.after(async () => {
    await db.delete(appOpensTable).where(eq(appOpensTable.userId, user.id));
    await db.delete(usersTable).where(eq(usersTable.id, user.id));
  });

  await ensureAppOpensSchema();
  await recordAppOpen(user.id);
  await recordAppOpen(user.id);

  const rows = await db
    .select({ n: count() })
    .from(appOpensTable)
    .where(eq(appOpensTable.userId, user.id));
  assert.equal(Number(rows[0]?.n ?? 0), 1);
});