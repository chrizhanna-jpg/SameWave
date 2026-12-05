/**
 * Aggregate real-user Moment uploads by topic (theme) and feeling (emotion)
 * over a rolling UTC window — same filters as GET /api/admin/activity posts.
 */
import { sql } from "drizzle-orm";
import { db } from "@workspace/db";

import type { CountMap } from "./dailyTopicPicker";

export type MomentUploadCounts = {
  byTopic: CountMap;
  byFeeling: CountMap;
  windowDays: number;
  fetchedAt: string;
};

function rowsToMap(
  rows: { rows: Record<string, unknown>[] },
  keyField: string,
): CountMap {
  const out: Record<string, number> = {};
  for (const raw of rows.rows) {
    const key = String(raw[keyField] ?? "").trim();
    if (!key) continue;
    const count = Number(raw.count ?? 0);
    if (!Number.isFinite(count) || count <= 0) continue;
    out[key] = count;
  }
  return out;
}

export async function fetchMomentUploadCounts(
  windowDays: number,
): Promise<MomentUploadCounts> {
  const days = Math.max(1, Math.min(90, Math.floor(windowDays)));
  const topicRows = await db.execute(sql`
    SELECT
      p.theme AS theme,
      count(*)::int AS count
    FROM photos p
    JOIN users u ON u.id = p.user_id
    WHERE p.status = 'active'
      AND p.created_at >= (now() AT TIME ZONE 'UTC')::date - (${days}::int - 1) * interval '1 day'
      AND p.id NOT LIKE 'stock_%'
      AND p.id NOT LIKE 'atlas_global_seed_%'
      AND p.user_id NOT LIKE 'stock_%'
      AND p.user_id NOT LIKE 'atlas_global_seed_%'
      AND trim(p.theme) <> ''
    GROUP BY p.theme
  `);

  const feelingRows = await db.execute(sql`
    SELECT
      lower(trim(p.emotion)) AS emotion,
      count(*)::int AS count
    FROM photos p
    JOIN users u ON u.id = p.user_id
    WHERE p.status = 'active'
      AND p.created_at >= (now() AT TIME ZONE 'UTC')::date - (${days}::int - 1) * interval '1 day'
      AND p.id NOT LIKE 'stock_%'
      AND p.id NOT LIKE 'atlas_global_seed_%'
      AND p.user_id NOT LIKE 'stock_%'
      AND p.user_id NOT LIKE 'atlas_global_seed_%'
      AND p.emotion IS NOT NULL
      AND trim(p.emotion) <> ''
    GROUP BY lower(trim(p.emotion))
  `);

  return {
    byTopic: rowsToMap(topicRows, "theme"),
    byFeeling: rowsToMap(feelingRows, "emotion"),
    windowDays: days,
    fetchedAt: new Date().toISOString(),
  };
}