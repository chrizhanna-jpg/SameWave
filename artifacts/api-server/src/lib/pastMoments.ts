/**
 * Past moments = the owner's own uploads still on the server for rematch.
 * Active + non-expired always qualify. Echo-attached rows also qualify after
 * expiry (purge skips them) so Match again can reactivate without a 404.
 */

export type PastMomentEligibility = {
  status: string;
  /** ISO / Date; null means never expires (e.g. Pro indefinite). */
  expiresAt: Date | string | null;
  echoAttached: boolean;
  reportCount?: number;
};

const REPORT_HIDE_THRESHOLD = 3;

function asDate(value: Date | string | null | undefined): Date | null {
  if (value == null) return null;
  if (value instanceof Date) return Number.isFinite(value.getTime()) ? value : null;
  const ms = Date.parse(String(value));
  return Number.isFinite(ms) ? new Date(ms) : null;
}

export function isExpiredAt(
  expiresAt: Date | string | null | undefined,
  now: Date = new Date(),
): boolean {
  const d = asDate(expiresAt ?? null);
  if (!d) return false;
  return d.getTime() <= now.getTime();
}

/** Whether a row belongs in GET /photos/mine. */
export function isPastMomentEligible(
  row: PastMomentEligibility,
  now: Date = new Date(),
): boolean {
  if (String(row.status ?? "") !== "active") return false;
  const reports = Number(row.reportCount ?? 0);
  if (Number.isFinite(reports) && reports >= REPORT_HIDE_THRESHOLD) return false;
  if (!isExpiredAt(row.expiresAt, now)) return true;
  return Boolean(row.echoAttached);
}

/**
 * Image GET visibility. Owners may load their own active photo even after
 * expires_at (echo-kept thumbs / Match again before reactivate). Non-owners
 * still require non-expired.
 */
export function ownerOrFreshImageVisible(opts: {
  status: string;
  reportCount: number;
  expiresAt: Date | string | null;
  isOwner: boolean;
  now?: Date;
  reportHideThreshold?: number;
}): boolean {
  if (String(opts.status ?? "") !== "active") return false;
  const hideAt = opts.reportHideThreshold ?? REPORT_HIDE_THRESHOLD;
  if (opts.reportCount >= hideAt) return false;
  if (opts.isOwner) return true;
  return !isExpiredAt(opts.expiresAt, opts.now ?? new Date());
}

export type PastMomentDto = {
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
  /** Mutual echo id when this photo already has a Wave. */
  waveId: string | null;
};

export function mapPastMomentRow(
  raw: Record<string, unknown>,
  now: Date = new Date(),
): PastMomentDto | null {
  const id = String(raw.id ?? "").trim();
  if (!id) return null;
  const expiresAt = raw.expires_at ?? raw.expiresAt ?? null;
  const expired = isExpiredAt(
    expiresAt instanceof Date || typeof expiresAt === "string" ? expiresAt : null,
    now,
  );
  const echoAttached = raw.echo_attached === true || raw.echoAttached === true;
  const createdRaw = raw.created_at ?? raw.createdAt;
  const createdAt =
    createdRaw instanceof Date
      ? createdRaw.toISOString()
      : typeof createdRaw === "string" && Date.parse(createdRaw)
        ? new Date(createdRaw).toISOString()
        : new Date(0).toISOString();
  const expiresIso =
    expiresAt instanceof Date
      ? expiresAt.toISOString()
      : typeof expiresAt === "string" && Date.parse(expiresAt)
        ? new Date(expiresAt).toISOString()
        : null;
  const tags = Array.isArray(raw.tags)
    ? raw.tags.filter((t): t is string => typeof t === "string" && t.length > 0)
    : [];
  const subjects = Array.isArray(raw.subjects)
    ? raw.subjects.filter((t): t is string => typeof t === "string" && t.length > 0)
    : [];
  return {
    id,
    createdAt,
    theme: String(raw.theme ?? "").trim() || null,
    tags,
    subjects,
    emotion: String(raw.emotion ?? "").trim() || null,
    musicGenre: String(raw.music_genre ?? raw.musicGenre ?? "").trim() || null,
    expiresAt: expiresIso,
    expired,
    echoAttached,
    waveId: String(raw.wave_id ?? raw.waveId ?? "").trim() || null,
  };
}
