import { sql } from "drizzle-orm";
import { db } from "@workspace/db";
import { logger } from "./logger";

let ensured = false;

/** Idempotent DDL for the Daily topic override singleton. */
export async function ensureDailyTopicSchema(): Promise<void> {
  if (ensured) return;
  try {
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS daily_topic_override (
        id varchar PRIMARY KEY DEFAULT 'default',
        topic_id varchar(64),
        updated_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    await db.execute(sql`
      INSERT INTO daily_topic_override (id, topic_id, updated_at)
      VALUES ('default', NULL, now())
      ON CONFLICT (id) DO NOTHING
    `);
    ensured = true;
    logger.info("daily topic override schema ensured");
  } catch (err) {
    logger.error({ err }, "daily topic schema ensure failed");
  }
}

/** Test helper — allow re-running ensure after a mock reset. */
export function resetDailyTopicSchemaEnsuredForTests(): void {
  ensured = false;
}
