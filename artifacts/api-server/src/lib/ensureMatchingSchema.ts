import { sql } from "drizzle-orm";
import { db } from "@workspace/db";
import { logger } from "./logger";

let ensured = false;

/** Idempotent DDL for matching settings + presentation counters. */
export async function ensureMatchingSchema(): Promise<void> {
  if (ensured) return;
  try {
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS matching_settings (
        id varchar PRIMARY KEY DEFAULT 'default',
        show_all boolean NOT NULL DEFAULT true,
        weight_emotion double precision NOT NULL DEFAULT 70,
        weight_topic double precision NOT NULL DEFAULT 45,
        weight_same_day_topic double precision NOT NULL DEFAULT 220,
        related_emotion_factor double precision NOT NULL DEFAULT 0.45,
        updated_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS match_presentation_daily (
        day date PRIMARY KEY,
        photos_sent bigint NOT NULL DEFAULT 0,
        requests bigint NOT NULL DEFAULT 0,
        by_emotion jsonb NOT NULL DEFAULT '{}'::jsonb,
        by_topic jsonb NOT NULL DEFAULT '{}'::jsonb,
        updated_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS match_presentation_by_user (
        day date NOT NULL,
        viewer_user_id varchar NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        photos_sent bigint NOT NULL DEFAULT 0,
        requests bigint NOT NULL DEFAULT 0,
        updated_at timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY (day, viewer_user_id)
      )
    `);
    await db.execute(sql`
      CREATE INDEX IF NOT EXISTS match_presentation_by_user_day_idx
        ON match_presentation_by_user (day)
    `);
    await db.execute(sql`
      CREATE INDEX IF NOT EXISTS match_presentation_by_user_viewer_idx
        ON match_presentation_by_user (viewer_user_id)
    `);
    ensured = true;
    logger.info("matching settings and presentation schema ensured");
  } catch (err) {
    // Do not throw — Match must keep working if DDL fails / table missing.
    logger.error({ err }, "matching schema ensure failed");
  }
}

/** Test helper — allow re-running ensure after a mock reset. */
export function resetMatchingSchemaEnsuredForTests(): void {
  ensured = false;
}
