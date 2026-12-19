import { sql } from "drizzle-orm";
import { db } from "@workspace/db";
import { logger } from "./logger";

let ensured = false;

/** Idempotent DDL for app open tracking (safe on every boot). */
export async function ensureAppOpensSchema(): Promise<void> {
  if (ensured) return;
  try {
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS app_opens (
        id varchar PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id varchar NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        opened_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    await db.execute(sql`
      CREATE INDEX IF NOT EXISTS app_opens_user_opened_at_idx
        ON app_opens (user_id, opened_at)
    `);
    await db.execute(sql`
      CREATE INDEX IF NOT EXISTS app_opens_opened_at_idx
        ON app_opens (opened_at)
    `);
    ensured = true;
    logger.info("app_opens schema ensured");
  } catch (err) {
    logger.warn({ err }, "app_opens schema ensure failed");
  }
}

/** Test helper — allow re-running ensure after a mock reset. */
export function resetAppOpensSchemaEnsuredForTests(): void {
  ensured = false;
}