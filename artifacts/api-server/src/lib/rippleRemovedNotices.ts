/**
 * One-time in-app notices when a pending Ripple is cleared because the owner
 * removed their upload. No push; wording never names who removed it.
 */
import { sql } from "drizzle-orm";
import { db } from "@workspace/db";
import { logger } from "./logger";

export const RIPPLE_REMOVED_NOTICE_MESSAGE =
  "That moment was removed by its owner, so the Ripple has gone.";

let ensured = false;

export async function ensureRippleRemovedNoticesSchema(): Promise<void> {
  if (ensured) return;
  try {
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS ripple_removed_notices (
        id varchar PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id varchar NOT NULL,
        message text NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        seen_at timestamptz
      )
    `);
    await db.execute(sql`
      CREATE INDEX IF NOT EXISTS ripple_removed_notices_user_unseen_idx
      ON ripple_removed_notices (user_id)
      WHERE seen_at IS NULL
    `);
    ensured = true;
  } catch (err) {
    logger.warn({ err }, "ripple_removed_notices ensure failed");
  }
}

export async function queueRippleRemovedNotices(
  userIds: Iterable<string>,
  options?: { message?: string },
): Promise<void> {
  const message = options?.message ?? RIPPLE_REMOVED_NOTICE_MESSAGE;
  const unique = [...new Set([...userIds].map((id) => id.trim()).filter(Boolean))];
  if (unique.length === 0) return;
  try {
    for (const userId of unique) {
      await db.execute(sql`
        INSERT INTO ripple_removed_notices (user_id, message)
        VALUES (${userId}, ${message})
      `);
    }
  } catch {
    // Optional table — removal still succeeds.
  }
}

export async function peekRippleRemovedNotice(
  userId: string,
): Promise<{ pending: boolean; message: string }> {
  try {
    const rows = await db.execute(sql`
      SELECT message
      FROM ripple_removed_notices
      WHERE user_id = ${userId}
        AND seen_at IS NULL
      ORDER BY created_at ASC
      LIMIT 1
    `);
    const row = rows.rows[0] as { message?: string } | undefined;
    if (!row?.message) {
      return { pending: false, message: RIPPLE_REMOVED_NOTICE_MESSAGE };
    }
    return { pending: true, message: String(row.message) };
  } catch {
    return { pending: false, message: RIPPLE_REMOVED_NOTICE_MESSAGE };
  }
}

export async function ackRippleRemovedNotices(userId: string): Promise<void> {
  try {
    await db.execute(sql`
      UPDATE ripple_removed_notices
      SET seen_at = now()
      WHERE user_id = ${userId}
        AND seen_at IS NULL
    `);
  } catch {
    // Optional table.
  }
}