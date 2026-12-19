/**
 * Moderator review for user-reported photos.
 * Auto-hide still uses REPORT_HIDE_THRESHOLD on report_count; Keep clears
 * reports so the photo returns to the candidate pool; Remove sets status
 * removed so it never returns.
 */
import { eq, sql } from "drizzle-orm";
import { db, photosTable, reportsTable } from "@workspace/db";
import { invalidateCachedDisplayBytes } from "./photoImageResize";
import { getPhotoObject } from "./r2PhotoStore";
import type { PhotoObjectKeys } from "./bestEffortPurgePhotoObjects";

export const REPORT_HIDE_THRESHOLD = 3;

export type ReportedPhotoRow = {
  photoId: string;
  reportCount: number;
  status: string;
  autoHidden: boolean;
  firstReportedAt: string | null;
  lastReportedAt: string | null;
  reasons: string[];
  thumbAvailable: boolean;
};

function iso(value: unknown): string | null {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "string" && value.trim()) {
    const ms = Date.parse(value);
    return Number.isFinite(ms) ? new Date(ms).toISOString() : value;
  }
  return null;
}

export function isAutoHidden(
  reportCount: number,
  status: string,
  hideAt: number = REPORT_HIDE_THRESHOLD,
): boolean {
  if (String(status) !== "active") return false;
  return Number(reportCount) >= hideAt;
}

/** Photos with ≥1 report still in review (active). Most-reported, then newest. */
export async function listReportedPhotos(limit = 80): Promise<ReportedPhotoRow[]> {
  const cap = Math.max(1, Math.min(200, Math.floor(limit)));
  const rows = await db.execute(sql`
    SELECT
      p.id AS photo_id,
      p.report_count AS report_count,
      p.status AS status,
      min(r.created_at) AS first_reported_at,
      max(r.created_at) AS last_reported_at,
      array_remove(array_agg(DISTINCT NULLIF(btrim(r.reason), '')), NULL) AS reasons,
      (
        COALESCE(NULLIF(btrim(p.deck_preview_base64), ''), '') <> ''
        OR COALESCE(NULLIF(btrim(p.display_bytes_base64), ''), '') <> ''
        OR COALESCE(NULLIF(btrim(p.deck_preview_key), ''), '') <> ''
        OR COALESCE(NULLIF(btrim(p.display_key), ''), '') <> ''
      ) AS thumb_available
    FROM photos p
    JOIN reports r ON r.photo_id = p.id
    WHERE p.status = 'active'
      AND p.report_count >= 1
      AND p.id NOT LIKE 'stock_%'
      AND p.id NOT LIKE 'atlas_global_seed_%'
    GROUP BY p.id
    ORDER BY p.report_count DESC, max(r.created_at) DESC NULLS LAST
    LIMIT ${cap}
  `);

  return (rows.rows as Array<Record<string, unknown>>).map((r) => {
    const reportCount = Number(r.report_count ?? 0);
    const status = String(r.status ?? "active");
    const reasonsRaw = r.reasons;
    const reasons = Array.isArray(reasonsRaw)
      ? reasonsRaw.map((x) => String(x)).filter(Boolean)
      : [];
    return {
      photoId: String(r.photo_id ?? ""),
      reportCount,
      status,
      autoHidden: isAutoHidden(reportCount, status),
      firstReportedAt: iso(r.first_reported_at),
      lastReportedAt: iso(r.last_reported_at),
      reasons,
      thumbAvailable: Boolean(r.thumb_available),
    };
  });
}

/** Clear reports and restore report_count so the photo can re-enter Match. */
export async function keepReportedPhoto(photoId: string): Promise<
  | { ok: true; photoId: string; reportCount: number }
  | { ok: false; error: string }
> {
  const id = String(photoId ?? "").trim();
  if (!id || id.length > 64) return { ok: false, error: "invalid photo id" };

  const found = await db
    .select({
      id: photosTable.id,
      status: photosTable.status,
      reportCount: photosTable.reportCount,
    })
    .from(photosTable)
    .where(eq(photosTable.id, id))
    .limit(1);
  const row = found[0];
  if (!row) return { ok: false, error: "photo not found" };
  if (row.status !== "active") return { ok: false, error: "photo not active" };

  await db.delete(reportsTable).where(eq(reportsTable.photoId, id));
  await db
    .update(photosTable)
    .set({ reportCount: 0 })
    .where(eq(photosTable.id, id));
  invalidateCachedDisplayBytes(id);
  return { ok: true, photoId: id, reportCount: 0 };
}

/** Permanent take-down: status=removed (stays out of candidate pool). */
export async function removeReportedPhoto(photoId: string): Promise<
  | { ok: true; photoId: string; status: string; purgedKeys: PhotoObjectKeys }
  | { ok: false; error: string }
> {
  const id = String(photoId ?? "").trim();
  if (!id || id.length > 64) return { ok: false, error: "invalid photo id" };

  const found = await db
    .select({
      id: photosTable.id,
      originalKey: photosTable.originalKey,
      displayKey: photosTable.displayKey,
      deckPreviewKey: photosTable.deckPreviewKey,
      audioKey: photosTable.audioKey,
    })
    .from(photosTable)
    .where(eq(photosTable.id, id))
    .limit(1);
  const existing = found[0];
  if (!existing) return { ok: false, error: "photo not found" };

  const updated = await db
    .update(photosTable)
    .set({ status: "removed" })
    .where(eq(photosTable.id, id))
    .returning({ id: photosTable.id, status: photosTable.status });
  const row = updated[0];
  if (!row) return { ok: false, error: "photo not found" };
  invalidateCachedDisplayBytes(id);
  return {
    ok: true,
    photoId: row.id,
    status: row.status,
    purgedKeys: {
      originalKey: existing.originalKey,
      displayKey: existing.displayKey,
      deckPreviewKey: existing.deckPreviewKey,
      audioKey: existing.audioKey,
    },
  };
}

/** Moderator thumb bytes — ignores report_count hide threshold. */
export async function loadReportedPhotoThumb(
  photoId: string,
): Promise<{ buf: Buffer; mime: string } | null> {
  const id = String(photoId ?? "").trim();
  if (!id || id.length > 64) return null;

  const rows = await db.execute(sql`
    SELECT
      COALESCE(NULLIF(btrim(deck_preview_mime), ''), 'image/jpeg') AS deck_mime,
      COALESCE(NULLIF(btrim(display_mime), ''), 'image/jpeg') AS display_mime,
      COALESCE(NULLIF(btrim(mime_type), ''), 'image/jpeg') AS mime_type,
      COALESCE(NULLIF(btrim(deck_preview_key), ''), '') AS deck_key,
      COALESCE(NULLIF(btrim(display_key), ''), '') AS display_key,
      COALESCE(NULLIF(btrim(deck_preview_base64), ''), '') AS deck_b64,
      COALESCE(NULLIF(btrim(display_bytes_base64), ''), '') AS display_b64
    FROM photos
    WHERE id::text = ${id}
      AND status = 'active'
    LIMIT 1
  `);
  const r = rows.rows[0] as Record<string, unknown> | undefined;
  if (!r) return null;

  const deckKey = String(r.deck_key ?? "").trim();
  const displayKey = String(r.display_key ?? "").trim();
  const deckB64 = String(r.deck_b64 ?? "").trim();
  const displayB64 = String(r.display_b64 ?? "").trim();
  const deckMime = String(r.deck_mime ?? "image/jpeg");
  const displayMime = String(r.display_mime ?? "image/jpeg");

  if (deckKey) {
    const obj = await getPhotoObject(deckKey);
    if (obj) return { buf: obj.body, mime: obj.contentType.startsWith("image/") ? obj.contentType : deckMime };
  }
  if (deckB64) return { buf: Buffer.from(deckB64, "base64"), mime: deckMime };
  if (displayKey) {
    const obj = await getPhotoObject(displayKey);
    if (obj) {
      return {
        buf: obj.body,
        mime: obj.contentType.startsWith("image/") ? obj.contentType : displayMime,
      };
    }
  }
  if (displayB64) return { buf: Buffer.from(displayB64, "base64"), mime: displayMime };
  return null;
}
