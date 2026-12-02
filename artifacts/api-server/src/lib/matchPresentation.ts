/**
 * Compact Match presentation counters — photos returned to phones via
 * /photos/candidates (not confirmed views). Fire-and-forget; never throws
 * to callers.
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

export type MatchPresentationIncrement = {
  photoCount: number;
  emotion?: string | null;
  topic?: string | null;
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
  } catch (err) {
    logger.warn({ err, day, photos }, "match presentation counter skipped");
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
