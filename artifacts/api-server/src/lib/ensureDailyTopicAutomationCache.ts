/**
 * Optional cache of automated Daily picks per UTC day (anti-repeat + audit).
 * Safe to skip — reads/writes no-op when the table is missing.
 */
import { sql } from "drizzle-orm";
import { db } from "@workspace/db";
import { logger } from "./logger";

let ensured = false;

export async function ensureDailyTopicAutomationCache(): Promise<void> {
  if (ensured) return;
  try {
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS daily_topic_automation_cache (
        day date PRIMARY KEY,
        topic_id varchar(64),
        feeling_id text,
        updated_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    ensured = true;
  } catch (err) {
    logger.warn({ err }, "daily_topic_automation_cache ensure failed");
  }
}

export async function readAutomationCacheDay(
  dayUtc: string,
): Promise<{ topicId: string | null; feelingId: string | null } | null> {
  try {
    const rows = await db.execute(sql`
      SELECT topic_id, feeling_id
      FROM daily_topic_automation_cache
      WHERE day = ${dayUtc}::date
      LIMIT 1
    `);
    const row = rows.rows[0] as Record<string, unknown> | undefined;
    if (!row) return null;
    return {
      topicId:
        typeof row.topic_id === "string" && row.topic_id.trim()
          ? row.topic_id.trim()
          : null,
      feelingId:
        typeof row.feeling_id === "string" && row.feeling_id.trim()
          ? row.feeling_id.trim()
          : null,
    };
  } catch {
    return null;
  }
}

export async function writeAutomationCacheDay(
  dayUtc: string,
  topicId: string | null,
  feelingId: string | null,
): Promise<void> {
  try {
    await db.execute(sql`
      INSERT INTO daily_topic_automation_cache (day, topic_id, feeling_id, updated_at)
      VALUES (${dayUtc}::date, ${topicId}, ${feelingId}, now())
      ON CONFLICT (day) DO UPDATE SET
        topic_id = EXCLUDED.topic_id,
        feeling_id = EXCLUDED.feeling_id,
        updated_at = now()
    `);
  } catch {
    // Optional table — ignore.
  }
}