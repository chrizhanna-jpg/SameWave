/**
 * Compact Match presentation counters — photos returned to phones via
 * /photos/candidates (not confirmed views). Fire-and-forget; never throws
 * to callers. Global daily aggregates + per-viewer daily upserts.
 */
import { sql } from "drizzle-orm";
import { db } from "@workspace/db";
import { logger } from "./logger";

function utcDayString(d = new Date()): string {
  return d.toISOString().slice(0, 10);
}

function sanitizeKey(raw: string | null | undefined, max = 48): string | null {
  if (!raw || typeof raw !== "string") return null;
  const v = raw.trim().toLowerCase().slice(0, max);
  if (!v || v.startsWith("s:")) return null;
  if (!/^[a-z0-9_.:-]+$/i.test(v)) return null;
  return v;
}

/** Short readable id for moderator tables — never an email. */
export function shortUserLabel(userId: string): string {
  const id = String(userId || "");
  if (id.length <= 10) return id;
  return `${id.slice(0, 6)}…${id.slice(-4)}`;
}

/**
 * Prefer a non-email auth id (e.g. Clerk user_…) when present; else short user id.
 * Never returns email addresses.
 */
export function viewerDisplayLabel(
  userId: string,
  authId: string | null | undefined,
): string {
  const auth = typeof authId === "string" ? authId.trim() : "";
  if (auth && !auth.includes("@")) {
    if (auth.length <= 18) return auth;
    return `${auth.slice(0, 12)}…`;
  }
  return shortUserLabel(userId);
}

export type MatchPresentationIncrement = {
  photoCount: number;
  emotion?: string | null;
  topic?: string | null;
  /** Viewer who received the candidate list (Match rippling). */
  viewerUserId?: string | null;
};

/**
 * Upsert today's counters. Safe to call without await from the request path.
 * Errors are logged and swallowed.
 */
export async function recordMatchPresentation(
  input: MatchPresentationIncrement,
): Promise<void> {
  const photos = Math.max(0, Math.floor(Number(input.photoCount) || 0));
  if (photos <= 0) return;
  const day = utcDayString();
  const emotion = sanitizeKey(input.emotion);
  const topic = sanitizeKey(input.topic);
  const viewerId =
    typeof input.viewerUserId === "string" && input.viewerUserId.trim()
      ? input.viewerUserId.trim()
      : null;
  try {
    await db.execute(sql`
      INSERT INTO match_presentation_daily (
        day, photos_sent, requests, by_emotion, by_topic, updated_at
      ) VALUES (
        ${day}::date,
        ${photos},
        1,
        '{}'::jsonb,
        '{}'::jsonb,
        now()
      )
      ON CONFLICT (day) DO UPDATE SET
        photos_sent = match_presentation_daily.photos_sent + EXCLUDED.photos_sent,
        requests = match_presentation_daily.requests + 1,
        updated_at = now()
    `);
    if (emotion) {
      await db.execute(sql`
        UPDATE match_presentation_daily SET
          by_emotion = jsonb_set(
            COALESCE(by_emotion, '{}'::jsonb),
            ARRAY[${emotion}],
            to_jsonb(
              COALESCE((by_emotion->>${emotion})::int, 0) + ${photos}
            ),
            true
          )
        WHERE day = ${day}::date
      `);
    }
    if (topic) {
      await db.execute(sql`
        UPDATE match_presentation_daily SET
          by_topic = jsonb_set(
            COALESCE(by_topic, '{}'::jsonb),
            ARRAY[${topic}],
            to_jsonb(
              COALESCE((by_topic->>${topic})::int, 0) + ${photos}
            ),
            true
          )
        WHERE day = ${day}::date
      `);
    }
    if (viewerId) {
      await db.execute(sql`
        INSERT INTO match_presentation_by_user (
          day, viewer_user_id, photos_sent, requests, updated_at
        ) VALUES (
          ${day}::date,
          ${viewerId},
          ${photos},
          1,
          now()
        )
        ON CONFLICT (day, viewer_user_id) DO UPDATE SET
          photos_sent = match_presentation_by_user.photos_sent + EXCLUDED.photos_sent,
          requests = match_presentation_by_user.requests + 1,
          updated_at = now()
      `);
    }
  } catch (err) {
    logger.warn({ err, day, photos, viewerId }, "match presentation counter skipped");
  }
}

/** Schedule increment without blocking the Match response. */
export function recordMatchPresentationFireAndForget(
  input: MatchPresentationIncrement,
): void {
  void recordMatchPresentation(input);
}

export type MatchPresentationStats = {
  /** Clarifies these are API deliveries, not views. */
  note: string;
  today: { day: string; photosSent: number; requests: number };
  last7Days: { photosSent: number; requests: number };
  total: { photosSent: number; requests: number };
  averagePhotosPerRequest: {
    today: number;
    last7Days: number;
    total: number;
  };
};

function avg(photos: number, requests: number): number {
  if (requests <= 0) return 0;
  return Math.round((photos / requests) * 100) / 100;
}

export async function getMatchPresentationStats(): Promise<MatchPresentationStats> {
  const note =
    "Counts photos sent to phones in Match candidate API responses — not confirmed views.";
  const empty: MatchPresentationStats = {
    note,
    today: { day: utcDayString(), photosSent: 0, requests: 0 },
    last7Days: { photosSent: 0, requests: 0 },
    total: { photosSent: 0, requests: 0 },
    averagePhotosPerRequest: { today: 0, last7Days: 0, total: 0 },
  };
  try {
    const today = utcDayString();
    const rows = await db.execute(sql`
      SELECT
        day::text AS day,
        photos_sent::bigint AS photos_sent,
        requests::bigint AS requests
      FROM match_presentation_daily
      ORDER BY day DESC
    `);
    let todayPhotos = 0;
    let todayRequests = 0;
    let last7Photos = 0;
    let last7Requests = 0;
    let totalPhotos = 0;
    let totalRequests = 0;
    const cutoff = new Date();
    cutoff.setUTCDate(cutoff.getUTCDate() - 6);
    const cutoffDay = cutoff.toISOString().slice(0, 10);

    for (const raw of rows.rows) {
      const r = raw as Record<string, unknown>;
      const day = String(r.day ?? "");
      const photos = Number(r.photos_sent ?? 0);
      const requests = Number(r.requests ?? 0);
      totalPhotos += photos;
      totalRequests += requests;
      if (day === today) {
        todayPhotos = photos;
        todayRequests = requests;
      }
      if (day >= cutoffDay) {
        last7Photos += photos;
        last7Requests += requests;
      }
    }

    return {
      note,
      today: { day: today, photosSent: todayPhotos, requests: todayRequests },
      last7Days: { photosSent: last7Photos, requests: last7Requests },
      total: { photosSent: totalPhotos, requests: totalRequests },
      averagePhotosPerRequest: {
        today: avg(todayPhotos, todayRequests),
        last7Days: avg(last7Photos, last7Requests),
        total: avg(totalPhotos, totalRequests),
      },
    };
  } catch (err) {
    logger.warn({ err }, "match presentation stats unavailable");
    return empty;
  }
}

export type MatchUserEngagement = {
  userId: string;
  userLabel: string;
  photosSentToday: number;
  photosSentLast7Days: number;
  photosSentAllTime: number;
  requestsAllTime: number;
  /** Same-verdict votes by this user (Offer a Ripple). */
  ripplesSentAllTime: number;
  ripplesSentLast7Days: number;
  /**
   * Echoes aimed at this user (pending inbox) plus mutual waves they share —
   * read-only from echoes.
   */
  ripplesReceivedAllTime: number;
  ripplesReceivedLast7Days: number;
  /** Mutual echoes involving this user. */
  wavesAllTime: number;
  wavesLast7Days: number;
};

/**
 * Per-viewer Match photos sent + Ripple/Wave engagement for the dashboard.
 * Sorted by photosSentAllTime desc. Read-only except presentation upserts elsewhere.
 */
export async function getMatchPresentationByUser(
  limit = 100,
): Promise<MatchUserEngagement[]> {
  const cap = Math.min(Math.max(1, Math.floor(limit) || 100), 500);
  try {
    const today = utcDayString();
    const cutoff = new Date();
    cutoff.setUTCDate(cutoff.getUTCDate() - 6);
    const cutoffDay = cutoff.toISOString().slice(0, 10);

    const presentation = await db.execute(sql`
      SELECT
        viewer_user_id AS user_id,
        COALESCE(SUM(photos_sent), 0)::bigint AS photos_all,
        COALESCE(SUM(requests), 0)::bigint AS requests_all,
        COALESCE(SUM(photos_sent) FILTER (WHERE day::text = ${today}), 0)::bigint AS photos_today,
        COALESCE(SUM(photos_sent) FILTER (WHERE day::text >= ${cutoffDay}), 0)::bigint AS photos_week
      FROM match_presentation_by_user
      GROUP BY viewer_user_id
      ORDER BY photos_all DESC
      LIMIT ${cap}
    `);

    const byId = new Map<string, MatchUserEngagement>();
    for (const raw of presentation.rows) {
      const r = raw as Record<string, unknown>;
      const userId = String(r.user_id ?? "").trim();
      if (!userId) continue;
      byId.set(userId, {
        userId,
        userLabel: shortUserLabel(userId),
        photosSentToday: Number(r.photos_today ?? 0),
        photosSentLast7Days: Number(r.photos_week ?? 0),
        photosSentAllTime: Number(r.photos_all ?? 0),
        requestsAllTime: Number(r.requests_all ?? 0),
        ripplesSentAllTime: 0,
        ripplesSentLast7Days: 0,
        ripplesReceivedAllTime: 0,
        ripplesReceivedLast7Days: 0,
        wavesAllTime: 0,
        wavesLast7Days: 0,
      });
    }

    // Read-only engagement from votes + echoes (no new writes).
    // Ripples sent = same votes; received = pending inbox aimed at user;
    // Waves = mutual echoes the user is part of.
    const engagement = await db.execute(sql`
      WITH sent AS (
        SELECT
          v.voter_user_id AS user_id,
          count(*)::bigint AS all_time,
          count(*) FILTER (WHERE v.created_at >= ${cutoffDay}::date)::bigint AS week
        FROM votes v
        WHERE v.verdict = 'same'
          AND v.voter_user_id NOT LIKE 'stock_%'
          AND v.voter_user_id NOT LIKE 'atlas_global_seed_%'
        GROUP BY v.voter_user_id
      ),
      received AS (
        SELECT
          x.user_id,
          count(*)::bigint AS all_time,
          count(*) FILTER (WHERE x.created_at >= ${cutoffDay}::date)::bigint AS week
        FROM (
          SELECT
            CASE
              WHEN e.pending_from_user_id = e.user_low_id THEN e.user_high_id
              WHEN e.pending_from_user_id = e.user_high_id THEN e.user_low_id
              ELSE NULL
            END AS user_id,
            e.created_at AS created_at
          FROM echoes e
          WHERE e.state = 'pending'
            AND e.pending_from_user_id IS NOT NULL
            AND e.user_low_id NOT LIKE 'stock_%'
            AND e.user_high_id NOT LIKE 'stock_%'
            AND e.user_low_id NOT LIKE 'atlas_global_seed_%'
            AND e.user_high_id NOT LIKE 'atlas_global_seed_%'
        ) x
        WHERE x.user_id IS NOT NULL
        GROUP BY x.user_id
      ),
      waves AS (
        SELECT u.user_id, count(*)::bigint AS all_time, count(*) FILTER (
          WHERE e.mutual_at >= ${cutoffDay}::date
        )::bigint AS week
        FROM echoes e
        CROSS JOIN LATERAL (
          VALUES (e.user_low_id), (e.user_high_id)
        ) AS u(user_id)
        WHERE e.state = 'mutual'
          AND e.user_low_id NOT LIKE 'stock_%'
          AND e.user_high_id NOT LIKE 'stock_%'
          AND e.user_low_id NOT LIKE 'atlas_global_seed_%'
          AND e.user_high_id NOT LIKE 'atlas_global_seed_%'
        GROUP BY u.user_id
      )
      SELECT
        coalesce(s.user_id, r.user_id, w.user_id) AS user_id,
        COALESCE(s.all_time, 0)::bigint AS ripples_sent_all,
        COALESCE(s.week, 0)::bigint AS ripples_sent_week,
        COALESCE(r.all_time, 0)::bigint AS ripples_recv_all,
        COALESCE(r.week, 0)::bigint AS ripples_recv_week,
        COALESCE(w.all_time, 0)::bigint AS waves_all,
        COALESCE(w.week, 0)::bigint AS waves_week
      FROM sent s
      FULL OUTER JOIN received r ON r.user_id = s.user_id
      FULL OUTER JOIN waves w ON w.user_id = COALESCE(s.user_id, r.user_id)
      WHERE coalesce(s.user_id, r.user_id, w.user_id) IS NOT NULL
        AND coalesce(s.user_id, r.user_id, w.user_id) NOT LIKE 'stock_%'
        AND coalesce(s.user_id, r.user_id, w.user_id) NOT LIKE 'atlas_global_seed_%'
    `);

    for (const raw of engagement.rows) {
      const r = raw as Record<string, unknown>;
      const userId = String(r.user_id ?? "").trim();
      if (!userId) continue;
      const existing = byId.get(userId);
      const row: MatchUserEngagement = existing ?? {
        userId,
        userLabel: shortUserLabel(userId),
        photosSentToday: 0,
        photosSentLast7Days: 0,
        photosSentAllTime: 0,
        requestsAllTime: 0,
        ripplesSentAllTime: 0,
        ripplesSentLast7Days: 0,
        ripplesReceivedAllTime: 0,
        ripplesReceivedLast7Days: 0,
        wavesAllTime: 0,
        wavesLast7Days: 0,
      };
      row.ripplesSentAllTime = Number(r.ripples_sent_all ?? 0);
      row.ripplesSentLast7Days = Number(r.ripples_sent_week ?? 0);
      row.ripplesReceivedAllTime = Number(r.ripples_recv_all ?? 0);
      row.ripplesReceivedLast7Days = Number(r.ripples_recv_week ?? 0);
      row.wavesAllTime = Number(r.waves_all ?? 0);
      row.wavesLast7Days = Number(r.waves_week ?? 0);
      byId.set(userId, row);
    }

    // Prefer Clerk auth id as label when available (never email).
    const ids = [...byId.keys()];
    if (ids.length > 0) {
      const idList = sql.join(
        ids.map((id) => sql`${id}`),
        sql`, `,
      );
      const authRows = await db.execute(sql`
        SELECT id, auth_id
        FROM users
        WHERE id IN (${idList})
      `);
      for (const raw of authRows.rows) {
        const r = raw as Record<string, unknown>;
        const id = String(r.id ?? "");
        const row = byId.get(id);
        if (!row) continue;
        row.userLabel = viewerDisplayLabel(
          id,
          r.auth_id ? String(r.auth_id) : null,
        );
      }
    }

    return [...byId.values()]
      .sort(
        (a, b) =>
          b.photosSentAllTime - a.photosSentAllTime ||
          b.wavesAllTime - a.wavesAllTime ||
          b.ripplesSentAllTime - a.ripplesSentAllTime,
      )
      .slice(0, cap);
  } catch (err) {
    logger.warn({ err }, "match presentation by-user stats unavailable");
    return [];
  }
}
