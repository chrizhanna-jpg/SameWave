/**
 * Which Waves are new to this person, and which they have already opened.
 */
import type { Wave, WaveSide } from "./types";

function time(value: string | null): number | null {
  if (!value) return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}

/**
 * How long a just-caught Wave may stay on-device when a sync response briefly
 * omits it (server list lag after mutual offer/accept). After this, a missing
 * Wave is treated as gone from the server.
 */
export const LOCAL_WAVE_GRACE_MS = 10 * 60 * 1000;

/**
 * After the user opens / views a Wave, keep it through stale listWaves() for
 * much longer so "appear then vanish when I looked at it" cannot recur.
 */
export const PROTECTED_WAVE_KEEP_MS = 7 * 24 * 60 * 60 * 1000;

/** Stable key for the two photos in a Wave, order-independent. */
export function wavePhotoPairKey(wave: Pick<Wave, "mine" | "theirs">): string {
  const a = wave.mine.photoId;
  const b = wave.theirs.photoId;
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

/** Prefer on-device file URIs over data/https so ceremony never flashes a stale network bitmap. */
export function preferWaveUri(a: string | null | undefined, b: string | null | undefined): string | null {
  const score = (u: string | null | undefined) => {
    if (!u) return 0;
    if (/^(file|content):/i.test(u)) return 3;
    if (u.startsWith("data:")) return 2;
    return 1;
  };
  return score(a) >= score(b) ? (a ?? null) : (b ?? null);
}

function mergeWaveSide(local: WaveSide | undefined, remote: WaveSide): WaveSide {
  if (!local) return remote;
  // Only keep a local file URI when it belongs to the same photo — never let a
  // newly taken capture stick onto an unrelated Wave's mine/theirs slot.
  const samePhoto = local.photoId === remote.photoId;
  return {
    ...remote,
    uri: samePhoto ? preferWaveUri(local.uri, remote.uri) : remote.uri,
    captureCountryCode: remote.captureCountryCode ?? local.captureCountryCode,
    countrySource: remote.countrySource ?? local.countrySource,
    countryCode: remote.countryCode ?? local.countryCode,
    takenAt: remote.takenAt ?? local.takenAt,
    lat: remote.lat ?? local.lat,
    lng: remote.lng ?? local.lng,
    theme: remote.theme ?? local.theme,
    emotion: remote.emotion ?? local.emotion,
  };
}

/**
 * Insert or refresh one Wave without dropping the rest of the local list.
 * Same photo-pair replaces the prior row (server id wins).
 */
export function upsertWave(waves: readonly Wave[], wave: Wave): Wave[] {
  const pair = wavePhotoPairKey(wave);
  let prior: Wave | undefined;
  const rest: Wave[] = [];
  for (const existing of waves) {
    if (existing.id === wave.id || wavePhotoPairKey(existing) === pair) {
      prior = prior ?? existing;
      continue;
    }
    rest.push(existing);
  }
  const next: Wave = prior
    ? {
        id: wave.id,
        formedAt: wave.formedAt ?? prior.formedAt,
        mine: mergeWaveSide(prior.mine, wave.mine),
        theirs: mergeWaveSide(prior.theirs, wave.theirs),
      }
    : wave;
  return sortWaves([...rest, next]);
}

export type MergeWavesOptions = {
  /**
   * Wave ids the user has opened / we just remembered. Stale listWaves() must
   * not drop these on view (Chris: appear in Waves caught then vanish when opened).
   */
  protectIds?: ReadonlySet<string>;
  /** Optional remember timestamps (ms) — extends grace from rememberWave time. */
  rememberedAtById?: ReadonlyMap<string, number>;
};

/**
 * Merge a server Waves list into local state. Remote rows win identity; local
 * file URIs and recently formed / viewed local-only rows are kept so a stale
 * `listWaves()` cannot wipe a Wave that just appeared in Waves caught / map.
 */
export function mergeWaves(
  local: readonly Wave[],
  remote: readonly Wave[],
  nowMs: number = Date.now(),
  options?: MergeWavesOptions,
): Wave[] {
  const byId = new Map<string, Wave>();
  const pairToId = new Map<string, string>();
  const protectIds = options?.protectIds ?? new Set<string>();
  const rememberedAt = options?.rememberedAtById;

  for (const wave of local) {
    byId.set(wave.id, wave);
    pairToId.set(wavePhotoPairKey(wave), wave.id);
  }

  const remoteIds = new Set<string>();
  const remotePairs = new Set<string>();

  for (const wave of remote) {
    remoteIds.add(wave.id);
    const pair = wavePhotoPairKey(wave);
    remotePairs.add(pair);
    const priorId = pairToId.get(pair);
    const prior = byId.get(wave.id) ?? (priorId ? byId.get(priorId) : undefined);
    if (priorId && priorId !== wave.id) byId.delete(priorId);
    byId.set(wave.id, {
      id: wave.id,
      formedAt: wave.formedAt ?? prior?.formedAt ?? null,
      mine: mergeWaveSide(prior?.mine, wave.mine),
      theirs: mergeWaveSide(prior?.theirs, wave.theirs),
    });
    pairToId.set(pair, wave.id);
  }

  for (const [id, wave] of [...byId.entries()]) {
    if (remoteIds.has(id) || remotePairs.has(wavePhotoPairKey(wave))) continue;
    const remembered = rememberedAt?.get(id);
    const formed = time(wave.formedAt);
    const anchor = remembered ?? formed ?? nowMs;
    const age = nowMs - anchor;
    const protectedKeep = protectIds.has(id) && age <= PROTECTED_WAVE_KEEP_MS;
    const recentKeep = age <= LOCAL_WAVE_GRACE_MS;
    if (!protectedKeep && !recentKeep) byId.delete(id);
  }

  return sortWaves([...byId.values()]);
}

/** Newest first. Waves with no date go last. */
export function sortWaves(waves: readonly Wave[]): Wave[] {
  return [...waves].sort((a, b) => (time(b.formedAt) ?? 0) - (time(a.formedAt) ?? 0));
}

/**
 * Waves waiting to be opened, oldest first.
 *
 * `baselineAt` is when this app was first opened on this device. Waves formed
 * before then were seen in an earlier version, so they go straight to the map
 * instead of each replaying a reveal on first launch.
 */
export function unseenWaves(
  waves: readonly Wave[],
  seenIds: readonly string[],
  baselineAt: string | null,
): Wave[] {
  const seen = new Set(seenIds);
  const baseline = time(baselineAt);
  return waves
    .filter((wave) => {
      if (seen.has(wave.id)) return false;
      if (baseline === null) return true;
      const formed = time(wave.formedAt);
      return formed !== null && formed >= baseline;
    })
    .sort((a, b) => (time(a.formedAt) ?? 0) - (time(b.formedAt) ?? 0));
}

/** Finds a Wave from the two photo ids a notification carries, in either order. */
export function findWaveByPhotos(
  waves: readonly Wave[],
  photoA: string,
  photoB: string,
): Wave | null {
  return (
    waves.find(
      (w) =>
        (w.mine.photoId === photoA && w.theirs.photoId === photoB) ||
        (w.mine.photoId === photoB && w.theirs.photoId === photoA),
    ) ?? null
  );
}

/**
 * True when this Wave has not yet played the full-screen reveal (rings + swoosh).
 * Persisted `revealedIds` must stay in sync across push-tap and auto-reveal so
 * the ceremony never double-plays for the same id.
 */
export function shouldRevealWave(
  waveId: string,
  revealedIds: readonly string[],
): boolean {
  return Boolean(waveId) && !revealedIds.includes(waveId);
}

/**
 * Mutual Waves that still need the reveal ceremony, oldest first.
 * Same baseline rule as `unseenWaves`: pre-baseline Waves skip auto-reveal.
 */
export function unrevealedWaves(
  waves: readonly Wave[],
  revealedIds: readonly string[],
  baselineAt: string | null,
): Wave[] {
  const revealed = new Set(revealedIds);
  const baseline = time(baselineAt);
  return waves
    .filter((wave) => {
      if (revealed.has(wave.id)) return false;
      if (baseline === null) return true;
      const formed = time(wave.formedAt);
      return formed !== null && formed >= baseline;
    })
    .sort((a, b) => (time(a.formedAt) ?? 0) - (time(b.formedAt) ?? 0));
}

/** Idempotent append for a revealed Wave id. */
export function withRevealedWaveId(
  revealedIds: readonly string[],
  waveId: string,
): string[] {
  if (!waveId || revealedIds.includes(waveId)) return [...revealedIds];
  return [...revealedIds, waveId];
}
