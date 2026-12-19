/**
 * Active users block for GET /api/admin/activity (sign-ins, app opens, uploads · 7d).
 */
import { sql } from "drizzle-orm";
import { db } from "@workspace/db";
import { viewerDisplayLabel } from "./matchPresentation";

export type ActiveUsersSummary = {
  /** All rows with a Clerk auth id (historical signed-in accounts). */
  signedInAccountsTotal: number;
  /** New Clerk-linked accounts created in the rolling 7-day window. */
  newSignInsLast7Days: number;
  uniqueAppOpenersLast7Days: number;
  uniqueUploadersLast7Days: number;
};

export type ModerationActiveUserRow = {
  userLabel: string;
  homeCountry: string | null;
  /** users.created_at when auth_id is set — first sign-in / account row time. */
  signedUpAt: string | null;
  appOpenCount: number;
  uploadCount: number;
  lastOpenAt: string | null;
  lastUploadAt: string | null;
};

const REAL_USER_FILTER = sql`
  u.id NOT LIKE 'stock_%'
  AND u.id NOT LIKE 'atlas_global_seed_%'
`;

const REAL_PHOTO_FILTER = sql`
  p.status = 'active'
  AND p.id NOT LIKE 'stock_%'
  AND p.id NOT LIKE 'atlas_global_seed_%'
  AND p.user_id NOT LIKE 'stock_%'
  AND p.user_id NOT LIKE 'atlas_global_seed_%'
`;

function iso(value: unknown): string | null {
  if (value == null) return null;
  if (value instanceof Date) return value.toISOString();
  const s = String(value);
  return s.length > 0 ? s : null;
}

export async function fetchActiveUsersSummary(): Promise<ActiveUsersSummary> {
  const rows = await db.execute(sql`
    SELECT
      (SELECT count(*)::int FROM users u WHERE u.auth_id IS NOT NULL) AS signed_in_total,
      (SELECT count(*)::int FROM users u
        WHERE u.auth_id IS NOT NULL
          AND u.created_at > now() - interval '7 days'
          AND ${REAL_USER_FILTER}) AS new_sign_ins_7d,
      (SELECT count(DISTINCT ao.user_id)::int FROM app_opens ao
        JOIN users u ON u.id = ao.user_id
        WHERE ao.opened_at > now() - interval '7 days'
          AND ${REAL_USER_FILTER}) AS openers_7d,
      (SELECT count(DISTINCT p.user_id)::int FROM photos p
        WHERE ${REAL_PHOTO_FILTER}
          AND p.created_at > now() - interval '7 days') AS uploaders_7d
  `);
  const r = (rows.rows[0] ?? {}) as Record<string, unknown>;
  return {
    signedInAccountsTotal: Number(r.signed_in_total ?? 0),
    newSignInsLast7Days: Number(r.new_sign_ins_7d ?? 0),
    uniqueAppOpenersLast7Days: Number(r.openers_7d ?? 0),
    uniqueUploadersLast7Days: Number(r.uploaders_7d ?? 0),
  };
}

export async function fetchModerationActiveUsers(
  limit = 60,
): Promise<ModerationActiveUserRow[]> {
  const rows = await db.execute(sql`
    WITH upload_stats AS (
      SELECT
        p.user_id,
        count(*)::int AS upload_count,
        max(p.created_at) AS last_upload_at
      FROM photos p
      WHERE ${REAL_PHOTO_FILTER}
        AND p.created_at > now() - interval '7 days'
      GROUP BY p.user_id
    ),
    open_stats AS (
      SELECT
        ao.user_id,
        count(*)::int AS open_count,
        max(ao.opened_at) AS last_open_at
      FROM app_opens ao
      WHERE ao.opened_at > now() - interval '7 days'
      GROUP BY ao.user_id
    ),
    active_ids AS (
      SELECT user_id FROM upload_stats
      UNION
      SELECT user_id FROM open_stats
      UNION
      SELECT u.id AS user_id FROM users u
        WHERE u.auth_id IS NOT NULL
          AND u.created_at > now() - interval '7 days'
          AND ${REAL_USER_FILTER}
    )
    SELECT
      u.id AS user_id,
      u.auth_id AS auth_id,
      u.country_code AS home_country,
      u.created_at AS signed_up_at,
      COALESCE(os.open_count, 0) AS open_count,
      COALESCE(us.upload_count, 0) AS upload_count,
      os.last_open_at,
      us.last_upload_at,
      GREATEST(
        COALESCE(os.last_open_at, '-infinity'::timestamptz),
        COALESCE(us.last_upload_at, '-infinity'::timestamptz),
        CASE
          WHEN u.auth_id IS NOT NULL AND u.created_at > now() - interval '7 days'
          THEN u.created_at
          ELSE '-infinity'::timestamptz
        END
      ) AS sort_at
    FROM active_ids a
    JOIN users u ON u.id = a.user_id
    LEFT JOIN open_stats os ON os.user_id = u.id
    LEFT JOIN upload_stats us ON us.user_id = u.id
    WHERE ${REAL_USER_FILTER}
    ORDER BY sort_at DESC
    LIMIT ${limit}
  `);

  return rows.rows.map((raw) => {
    const r = raw as Record<string, unknown>;
    const authId = r.auth_id != null ? String(r.auth_id) : null;
    const signedUpAt =
      authId != null ? iso(r.signed_up_at) : null;
    return {
      userLabel: viewerDisplayLabel(String(r.user_id ?? ""), authId),
      homeCountry: r.home_country ? String(r.home_country) : null,
      signedUpAt,
      appOpenCount: Number(r.open_count ?? 0),
      uploadCount: Number(r.upload_count ?? 0),
      lastOpenAt: iso(r.last_open_at),
      lastUploadAt: iso(r.last_upload_at),
    };
  });
}