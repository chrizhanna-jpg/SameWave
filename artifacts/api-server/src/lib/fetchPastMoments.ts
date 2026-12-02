import { sql } from "drizzle-orm";
import { db } from "@workspace/db";

import {
  isPastMomentEligible,
  mapPastMomentRow,
  type PastMomentDto,
} from "./pastMoments";

const REPORT_HIDE_THRESHOLD = 3;

/** Owner's rematchable uploads — active, fresh, or echo-kept after expiry. */
export async function fetchPastMomentRows(userId: string): Promise<PastMomentDto[]> {
  const rows = await db.execute(sql`
    SELECT
      p.id::text AS id,
      p.created_at AS created_at,
      p.theme AS theme,
      p.tags AS tags,
      p.subjects AS subjects,
      p.emotion AS emotion,
      p.music_genre AS music_genre,
      p.expires_at AS expires_at,
      p.status AS status,
      p.report_count AS report_count,
      EXISTS (
        SELECT 1
        FROM echoes e
        WHERE e.photo_low_id = p.id OR e.photo_high_id = p.id
      ) AS echo_attached,
      (
        SELECT e.id::text
        FROM echoes e
        WHERE (e.photo_low_id = p.id OR e.photo_high_id = p.id)
          AND e.state = 'mutual'
        ORDER BY e.mutual_at DESC NULLS LAST, e.created_at DESC
        LIMIT 1
      ) AS wave_id
    FROM photos p
    WHERE p.user_id = ${userId}
      AND p.status = 'active'
      AND p.report_count < ${REPORT_HIDE_THRESHOLD}
      AND (
        p.expires_at IS NULL
        OR p.expires_at > now()
        OR EXISTS (
          SELECT 1
          FROM echoes e
          WHERE e.photo_low_id = p.id OR e.photo_high_id = p.id
        )
      )
    ORDER BY p.created_at DESC
    LIMIT 200
  `);

  const now = new Date();
  const out: PastMomentDto[] = [];
  for (const raw of rows.rows as Array<Record<string, unknown>>) {
    if (
      !isPastMomentEligible(
        {
          status: String(raw.status ?? "active"),
          expiresAt:
            raw.expires_at instanceof Date || typeof raw.expires_at === "string"
              ? raw.expires_at
              : null,
          echoAttached: raw.echo_attached === true,
          reportCount: Number(raw.report_count ?? 0),
        },
        now,
      )
    ) {
      continue;
    }
    const mapped = mapPastMomentRow(raw, now);
    if (mapped) out.push(mapped);
  }
  return out;
}
