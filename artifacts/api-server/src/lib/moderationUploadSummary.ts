/**
 * Read-only uploader + post totals for the moderation dashboard (real users only).
 * Same photo filters as GET /api/admin/activity posts.
 */
import { sql } from "drizzle-orm";
import { db } from "@workspace/db";

export type UploadWindowTotals = {
  distinctUploaders: number;
  posts: number;
};

export type ModerationUploadSummary = {
  allTime: UploadWindowTotals;
  last30Minutes: UploadWindowTotals;
  lastHour: UploadWindowTotals;
};

function rowTotals(raw: Record<string, unknown>, prefix: string): UploadWindowTotals {
  return {
    distinctUploaders: Number(raw[`users_${prefix}`] ?? 0),
    posts: Number(raw[`posts_${prefix}`] ?? 0),
  };
}

/** One aggregate query: distinct uploaders + post counts (all-time, 30m, 1h). */
export async function fetchModerationUploadSummary(): Promise<ModerationUploadSummary> {
  const rows = await db.execute(sql`
    SELECT
      count(*)::int AS posts_all,
      count(DISTINCT p.user_id)::int AS users_all,
      count(*) FILTER (WHERE p.created_at > now() - interval '30 minutes')::int AS posts_30m,
      count(DISTINCT p.user_id) FILTER (WHERE p.created_at > now() - interval '30 minutes')::int AS users_30m,
      count(*) FILTER (WHERE p.created_at > now() - interval '1 hour')::int AS posts_1h,
      count(DISTINCT p.user_id) FILTER (WHERE p.created_at > now() - interval '1 hour')::int AS users_1h
    FROM photos p
    WHERE p.status = 'active'
      AND p.id NOT LIKE 'stock_%'
      AND p.id NOT LIKE 'atlas_global_seed_%'
      AND p.user_id NOT LIKE 'stock_%'
      AND p.user_id NOT LIKE 'atlas_global_seed_%'
  `);
  const r = (rows.rows[0] ?? {}) as Record<string, unknown>;
  return {
    allTime: rowTotals(r, "all"),
    last30Minutes: rowTotals(r, "30m"),
    lastHour: rowTotals(r, "1h"),
  };
}