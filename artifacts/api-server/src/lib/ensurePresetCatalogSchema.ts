import { sql } from "drizzle-orm";
import { db } from "@workspace/db";
import { logger } from "./logger";

let ensured = false;

/** Idempotent DDL for moderator-managed Topics and Feelings. */
export async function ensurePresetCatalogSchema(): Promise<void> {
  if (ensured) return;
  try {
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS catalog_topics (
        id varchar(64) PRIMARY KEY,
        label varchar(80) NOT NULL,
        description varchar(240) NOT NULL DEFAULT '',
        aliases jsonb NOT NULL DEFAULT '[]'::jsonb,
        active boolean NOT NULL DEFAULT true,
        updated_at timestamptz NOT NULL DEFAULT now(),
        created_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS catalog_emotions (
        id varchar(64) PRIMARY KEY,
        label varchar(80) NOT NULL,
        description varchar(240) NOT NULL DEFAULT '',
        aliases jsonb NOT NULL DEFAULT '[]'::jsonb,
        related jsonb NOT NULL DEFAULT '[]'::jsonb,
        active boolean NOT NULL DEFAULT true,
        updated_at timestamptz NOT NULL DEFAULT now(),
        created_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    await db.execute(sql`
      CREATE INDEX IF NOT EXISTS catalog_topics_active_idx ON catalog_topics (active)
    `);
    await db.execute(sql`
      CREATE INDEX IF NOT EXISTS catalog_emotions_active_idx ON catalog_emotions (active)
    `);
    ensured = true;
    logger.info("preset catalog schema ensured");
  } catch (err) {
    logger.error({ err }, "preset catalog schema ensure failed");
  }
}

/** Test helper — allow re-running ensure after a mock reset. */
export function resetPresetCatalogSchemaEnsuredForTests(): void {
  ensured = false;
}
