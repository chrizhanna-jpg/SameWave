/**
 * Read-only moderator dashboard helpers: upload lists, deck-preview thumbs,
 * and batched Ripple / Wave tags from echoes.
 */
import { sql } from "drizzle-orm";
import { db } from "@workspace/db";
import {
  echoRowTagsPhoto,
  emptyPhotoEchoTags,
  type PhotoEchoTags,
} from "./moderationEchoTagRules";
import { shortUserLabel } from "./matchPresentation";

export type { PhotoEchoTags } from "./moderationEchoTagRules";
export { emptyPhotoEchoTags } from "./moderationEchoTagRules";

/** Same availability check as reported-photos thumbs (480px deck preview in R2). */
export const PHOTO_THUMB_AVAILABLE_SQL = sql`
  (
    COALESCE(NULLIF(btrim(p.deck_preview_base64), ''), '') <> ''
    OR COALESCE(NULLIF(btrim(p.display_bytes_base64), ''), '') <> ''
    OR COALESCE(NULLIF(btrim(p.deck_preview_key), ''), '') <> ''
    OR COALESCE(NULLIF(btrim(p.display_key), ''), '') <> ''
  )
`;

export type ModerationUserUpload = {
  photoId: string;
  createdAt: string;
  thumbAvailable: boolean;
};

const MAX_ECHO_TAG_IDS = 2500;
const MAX_UPLOADS_PER_USER = 120;

function normalizePhotoIds(raw: string[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const id of raw) {
    const v = String(id ?? "").trim();
    if (!v || v.length > 64 || seen.has(v)) continue;
    seen.add(v);
    out.push(v);
  }
  return out.slice(0, MAX_ECHO_TAG_IDS);
}

/**
 * One query for all photo ids: Ripple = pending inbox echo on this photo;
 * Wave = mutual echo (same meanings as echoes routes).
 */
export async function batchPhotoEchoTags(
  photoIds: string[],
): Promise<Record<string, PhotoEchoTags>> {
  const ids = normalizePhotoIds(photoIds);
  const tags: Record<string, PhotoEchoTags> = {};
  for (const id of ids) tags[id] = emptyPhotoEchoTags();
  if (ids.length === 0) return tags;

  const idList = sql.join(ids.map((id) => sql`${id}`), sql`, `);
  const rows = await db.execute(sql`
  WITH wanted AS (
    SELECT unnest(ARRAY[${idList}]::text[]) AS photo_id
  )
  SELECT
    w.photo_id,
    EXISTS (
      SELECT 1
      FROM echoes e
      WHERE (
          e.photo_low_id = w.photo_id
          OR e.photo_high_id = w.photo_id
        )
        AND e.state = 'pending'
        AND e.pending_from_user_id IS NOT NULL
        AND e.mutual_at IS NULL
    ) AS in_ripple,
    EXISTS (
      SELECT 1
      FROM echoes e
      WHERE (
          e.photo_low_id = w.photo_id
          OR e.photo_high_id = w.photo_id
        )
        AND (
          e.state = 'mutual'
          OR e.mutual_at IS NOT NULL
        )
    ) AS in_wave
    FROM wanted w
  `);

  for (const raw of rows.rows) {
    const r = raw as Record<string, unknown>;
    const photoId = String(r.photo_id ?? "");
    if (!photoId) continue;
    tags[photoId] = {
      inRipple: Boolean(r.in_ripple),
      inWave: Boolean(r.in_wave),
    };
  }
  return tags;
}

export type PhotoEchoMatch = {
  kind: "ripple" | "wave";
  partnerPhotoId: string;
  partnerUserId: string;
  partnerUserLabel: string;
  /** ISO time: mutual_at for waves, created_at for ripples. */
  at: string | null;
};

function isoTime(v: Date | string | null | undefined): string | null {
  if (v == null || v === "") return null;
  if (v instanceof Date) return v.toISOString();
  const d = new Date(String(v));
  return Number.isNaN(d.getTime()) ? String(v) : d.toISOString();
}

type RawEchoRow = {
  photoLowId: string;
  photoHighId: string;
  userLowId: string;
  userHighId: string;
  state: string;
  pendingFromUserId: string | null;
  createdAt: Date | string | null;
  mutualAt: Date | string | null;
};

/** Per photo: every Ripple / Wave pair (partner photo + short user id). */
export async function batchPhotoEchoMatches(
  photoIds: string[],
): Promise<Record<string, PhotoEchoMatch[]>> {
  const ids = normalizePhotoIds(photoIds);
  const out: Record<string, PhotoEchoMatch[]> = {};
  for (const id of ids) out[id] = [];
  if (ids.length === 0) return out;

  const idList = sql.join(ids.map((id) => sql`${id}`), sql`, `);
  const rows = await db.execute(sql`
    SELECT
      e.photo_low_id AS photo_low_id,
      e.photo_high_id AS photo_high_id,
      e.user_low_id AS user_low_id,
      e.user_high_id AS user_high_id,
      e.state AS state,
      e.pending_from_user_id AS pending_from_user_id,
      e.created_at AS created_at,
      e.mutual_at AS mutual_at
    FROM echoes e
    WHERE e.photo_low_id IN (${idList})
       OR e.photo_high_id IN (${idList})
  `);

  for (const raw of rows.rows) {
    const r = raw as Record<string, unknown>;
    const row: RawEchoRow = {
      photoLowId: String(r.photo_low_id ?? ""),
      photoHighId: String(r.photo_high_id ?? ""),
      userLowId: String(r.user_low_id ?? ""),
      userHighId: String(r.user_high_id ?? ""),
      state: String(r.state ?? ""),
      pendingFromUserId:
        r.pending_from_user_id != null && r.pending_from_user_id !== ""
          ? String(r.pending_from_user_id)
          : null,
      createdAt: (r.created_at as Date | string | null) ?? null,
      mutualAt: (r.mutual_at as Date | string | null) ?? null,
    };
    const tags = echoRowTagsPhoto(
      row.state,
      row.pendingFromUserId,
      row.mutualAt,
    );
    if (!tags.inRipple && !tags.inWave) continue;

    for (const photoId of ids) {
      if (photoId !== row.photoLowId && photoId !== row.photoHighId) continue;
      const onLow = photoId === row.photoLowId;
      const partnerPhotoId = onLow ? row.photoHighId : row.photoLowId;
      const partnerUserId = onLow ? row.userHighId : row.userLowId;
      const list = out[photoId] ?? [];
      if (tags.inWave) {
        list.push({
          kind: "wave",
          partnerPhotoId,
          partnerUserId,
          partnerUserLabel: shortUserLabel(partnerUserId),
          at: isoTime(row.mutualAt) ?? isoTime(row.createdAt),
        });
      } else if (tags.inRipple) {
        list.push({
          kind: "ripple",
          partnerPhotoId,
          partnerUserId,
          partnerUserLabel: shortUserLabel(partnerUserId),
          at: isoTime(row.createdAt),
        });
      }
      out[photoId] = list;
    }
  }

  for (const id of ids) {
    out[id].sort((a, b) => {
      const ta = a.at ? Date.parse(a.at) : 0;
      const tb = b.at ? Date.parse(b.at) : 0;
      return tb - ta;
    });
  }
  return out;
}

/** Recent uploads per viewer user id (newest first), for the per-user table. */
export async function listModerationUploadsByUserIds(
  userIds: string[],
  maxPerUser = MAX_UPLOADS_PER_USER,
): Promise<Map<string, ModerationUserUpload[]>> {
  const capUser = Math.max(1, Math.min(500, Math.floor(maxPerUser) || MAX_UPLOADS_PER_USER));
  const ids = [
    ...new Set(
      userIds
        .map((id) => String(id ?? "").trim())
        .filter((id) => id && !id.startsWith("stock_") && !id.startsWith("atlas_global_seed_")),
    ),
  ];
  const byUser = new Map<string, ModerationUserUpload[]>();
  for (const id of ids) byUser.set(id, []);
  if (ids.length === 0) return byUser;

  const idList = sql.join(ids.map((id) => sql`${id}`), sql`, `);
  const rows = await db.execute(sql`
    SELECT photo_id, user_id, created_at, thumb_available FROM (
      SELECT
        p.id AS photo_id,
        p.user_id AS user_id,
        p.created_at AS created_at,
        ${PHOTO_THUMB_AVAILABLE_SQL} AS thumb_available,
        row_number() OVER (
          PARTITION BY p.user_id
          ORDER BY p.created_at DESC
        ) AS rn
      FROM photos p
      WHERE p.status = 'active'
        AND p.user_id IN (${idList})
        AND p.id NOT LIKE 'stock_%'
        AND p.id NOT LIKE 'atlas_global_seed_%'
    ) ranked
    WHERE rn <= ${capUser}
    ORDER BY user_id, created_at DESC
  `);

  for (const raw of rows.rows) {
    const r = raw as Record<string, unknown>;
    const userId = String(r.user_id ?? "");
    const photoId = String(r.photo_id ?? "");
    if (!userId || !photoId) continue;
    const list = byUser.get(userId) ?? [];
    list.push({
      photoId,
      createdAt:
        r.created_at instanceof Date
          ? r.created_at.toISOString()
          : String(r.created_at ?? ""),
      thumbAvailable: Boolean(r.thumb_available),
    });
    byUser.set(userId, list);
  }
  return byUser;
}