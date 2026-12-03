import { sql } from "drizzle-orm";
import { db } from "@workspace/db";
import { logger } from "./logger";

let ensured = false;

/** Idempotent DDL for the Android latest-version singleton. */
export async function ensureAndroidLatestSchema(): Promise<void> {
  if (ensured) return;
  try {
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS android_latest (
        id varchar PRIMARY KEY DEFAULT 'default',
        version_code integer,
        version_name varchar(32),
        update_message text,
        updated_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    await db.execute(sql`
      INSERT INTO android_latest (id, version_code, version_name, update_message, updated_at)
      VALUES ('default', NULL, NULL, NULL, now())
      ON CONFLICT (id) DO NOTHING
    `);
    ensured = true;
    logger.info("android latest schema ensured");
  } catch (err) {
    logger.error({ err }, "android latest schema ensure failed");
  }
}

/** Test helper — allow re-running ensure after a mock reset. */
export function resetAndroidLatestSchemaEnsuredForTests(): void {
  ensured = false;
}
