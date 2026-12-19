import { sql } from "drizzle-orm";
import { db } from "@workspace/db";
import { ensureAppOpensSchema } from "./ensureAppOpensSchema";
import { logger } from "./logger";

/** Minimum gap between recorded opens for the same user. */
export const APP_OPEN_COOLDOWN_MINUTES = 20;

/**
 * Insert one app open when the user has no open in the cooldown window.
 * Best-effort: errors are logged and swallowed.
 */
export async function recordAppOpen(userId: string): Promise<void> {
  if (!userId) return;
  try {
    await ensureAppOpensSchema();
    await db.execute(sql`
      INSERT INTO app_opens (user_id, opened_at)
      SELECT ${userId}, now()
      WHERE NOT EXISTS (
        SELECT 1 FROM app_opens
        WHERE user_id = ${userId}
          AND opened_at > now() - (${APP_OPEN_COOLDOWN_MINUTES}::int * interval '1 minute')
      )
    `);
  } catch (err) {
    logger.warn({ err, userId }, "recordAppOpen failed");
  }
}

/** Fire-and-forget wrapper for request handlers and middleware. */
export function recordAppOpenBestEffort(userId: string): void {
  void recordAppOpen(userId);
}