/**
 * Account Past moments — server-owned uploads for rematch / Wave open.
 * Device ripples remain a cache for Match reach; this list is the source of truth.
 */

export type PastMoment = {
  id: string;
  createdAt: string;
  theme: string | null;
  tags: string[];
  subjects: string[];
  emotion: string | null;
  musicGenre: string | null;
  expiresAt: string | null;
  expired: boolean;
  echoAttached: boolean;
  waveId: string | null;
};

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() !== "" ? value.trim() : null;
}

function strings(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((v): v is string => typeof v === "string" && v.length > 0)
    : [];
}

/** Parse one row from GET /api/photos/mine. Skips unreadable entries. */
export function pastMomentFromRow(raw: unknown): PastMoment | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  const id = text(row.id);
  if (!id) return null;
  return {
    id,
    createdAt: text(row.createdAt) ?? text(row.created_at) ?? new Date(0).toISOString(),
    theme: text(row.theme),
    tags: strings(row.tags),
    subjects: strings(row.subjects),
    emotion: text(row.emotion),
    musicGenre: text(row.musicGenre) ?? text(row.music_genre),
    expiresAt: text(row.expiresAt) ?? text(row.expires_at),
    expired: row.expired === true,
    echoAttached: row.echoAttached === true || row.echo_attached === true,
    waveId: text(row.waveId) ?? text(row.wave_id),
  };
}

export function pastMomentsFromPayload(body: unknown): PastMoment[] {
  if (!body || typeof body !== "object") return [];
  const photos = (body as { photos?: unknown }).photos;
  if (!Array.isArray(photos)) return [];
  const out: PastMoment[] = [];
  const seen = new Set<string>();
  for (const entry of photos) {
    const moment = pastMomentFromRow(entry);
    if (!moment || seen.has(moment.id)) continue;
    seen.add(moment.id);
    out.push(moment);
  }
  return out;
}

/** Empty-state copy for Account Past moments. */
export const PAST_MOMENTS_EMPTY =
  "No past moments yet. Photos you send will live here.";
