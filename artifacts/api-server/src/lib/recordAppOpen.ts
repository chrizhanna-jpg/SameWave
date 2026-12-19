import { sql } from "drizzle-orm";
import { db } from "@workspace/db";
import { ensureAppOpensSchema } from "./ensureAppOpensSchema";

/** Dedupe parallel boot / foreground sync bursts (mobile calls many authenticated APIs). */
export const APP_OPEN_COOLDOWN_MINUTES = 20;

/**
 * Best-effort session open counter. Never throws; safe to call without await.
 * Triggered from resolveUserFromRequest after Clerk auth (incl. GET /api/users/me on boot).
 */
export function recordAppOpen(userId: string): void {
  if (!userId) return;
  void recordAppOpenInner(userId).catch(() => {});
}

async function recordAppOpenInner(userId: string): Promise<void> {
  await ensureAppOpensSchema();
  await db.execute(sql`
    INSERT INTO app_opens (user_id, opened_at)
    SELECT ${userId}, now()
    WHERE NOT EXISTS (
      SELECT 1 FROM app_opens ao
      WHERE ao.user_id = ${userId}
        AND ao.opened_at > now() - (${APP_OPEN_COOLDOWN_MINUTES}::int * interval '1 minute')
    )
  `);
}