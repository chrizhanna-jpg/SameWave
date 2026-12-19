/**
 * App-open cooldown deduplication (Neon test / local DATABASE_URL only).
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";

const databaseUrl = process.env.DATABASE_URL?.trim() ?? "";

function allowDatabase(): boolean {
  if (!databaseUrl) return false;
  if (
    /prod|production/i.test(databaseUrl) &&
    !/ancient-pine|aqwxwgt2|localhost|127\.0\.0\.1|gentle-surf-aqneew78/i.test(
      databaseUrl,
    )
  ) {
    return false;
  }
  return true;
}

test("recordAppOpen dedupes within cooldown window", async (t) => {
  if (!allowDatabase()) {
    t.skip("DATABASE_URL unset or production-like — skip app open integration");
    return;
  }

  const { sql, eq } = await import("drizzle-orm");
  const { db, usersTable, appOpensTable } = await import("@workspace/db");
  const { ensureAppOpensSchema, resetAppOpensSchemaEnsuredForTests } =
    await import("./ensureAppOpensSchema");
  const { recordAppOpen, APP_OPEN_COOLDOWN_MINUTES } = await import("./recordAppOpen");

  resetAppOpensSchemaEnsuredForTests();
  await ensureAppOpensSchema();

  const authId = `user_app_open_${randomUUID().replace(/-/g, "").slice(0, 14)}`;
  const [user] = await db
    .insert(usersTable)
    .values({ authId, deviceId: null, countryCode: "GB" })
    .returning({ id: usersTable.id });
  assert.ok(user?.id);

  t.after(async () => {
    await db.delete(appOpensTable).where(eq(appOpensTable.userId, user.id));
    await db.delete(usersTable).where(eq(usersTable.id, user.id));
  });

  recordAppOpen(user.id);
  recordAppOpen(user.id);
  recordAppOpen(user.id);
  await new Promise((r) => setTimeout(r, 400));

  const recent = await db.execute(sql`
    SELECT count(*)::int AS c FROM app_opens WHERE user_id = ${user.id}
  `);
  assert.equal(Number((recent.rows[0] as { c: number }).c), 1);

  await db.execute(sql`
    UPDATE app_opens
    SET opened_at = now() - (${APP_OPEN_COOLDOWN_MINUTES + 5}::int * interval '1 minute')
    WHERE user_id = ${user.id}
  `);

  recordAppOpen(user.id);
  await new Promise((r) => setTimeout(r, 400));

  const after = await db.execute(sql`
    SELECT count(*)::int AS c FROM app_opens WHERE user_id = ${user.id}
  `);
  assert.equal(Number((after.rows[0] as { c: number }).c), 2);
});

test("recordAppOpen wiring lives on resolveUserFromRequest", async () => {
  const { readFileSync } = await import("node:fs");
  const { fileURLToPath } = await import("node:url");
  const path = await import("node:path");
  const here = path.dirname(fileURLToPath(import.meta.url));
  const users = readFileSync(path.join(here, "users.ts"), "utf8");
  assert.match(users, /recordAppOpen\(/);
});