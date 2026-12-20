/**
 * Which Waves are new to this person, and which they have already opened.
 */
import type { Offer, Wave, WaveSide } from "./types";

/** Preview/demo inbox fixtures always use `myPhotoId` as the viewer's side. */
function offerSidesAreViewerFramed(offerId: string): boolean {
  const id = offerId.replace(/__pad\d+$/, "");
  return (
    id.startsWith("preview-inbox-offer-") || id.startsWith("demo-inbox-offer-")
  );
}

/** @deprecated prefer viewerOwnedPhotoIds — ripples alone can lag server inbox photos. */
export function viewerPhotoIds(
  ripples: readonly { photoId: string }[],
): ReadonlySet<string> {
  return viewerOwnedPhotoIds(ripples);
}

/**
 * Photo ids owned by the signed-in user (photos.user_id), merged from device
 * ripples and server GET /photos/mine. Used to frame inbox/Wave pairs when the
 * API's mine/theirs follows user_low/user_high slots instead of photo ownership.
 */
export function viewerOwnedPhotoIds(
  ripples: readonly { photoId: string }[],
  serverOwnedPhotoIds?: readonly string[],
): ReadonlySet<string> {
  const ids = new Set(ripples.map((r) => r.photoId).filter(Boolean));
  for (const id of serverOwnedPhotoIds ?? []) {
    if (id) ids.add(id);
  }
  return ids;
}

/** Ensure `mine` is always the viewer's photo for pair UI. */
export function orientWaveForViewer(wave: Wave, ownPhotoIds: ReadonlySet<string>): Wave {
  if (ownPhotoIds.has(wave.mine.photoId)) return wave;
  if (ownPhotoIds.has(wave.theirs.photoId)) {
    return {
      ...wave,
      mine: wave.theirs,
      theirs: wave.mine,
      startedByMe:
        wave.startedByMe === true ? false : wave.startedByMe === false ? true : wave.startedByMe,
    };
  }
  return wave;
}

/** Put the viewer-owned photo on mine/myUri (top) using ownership, not API slot labels. */
export function orientOfferForViewer(offer: Offer, ownedPhotoIds: ReadonlySet<string>): Offer {
  if (offerSidesAreViewerFramed(offer.id)) return offer;
  const myOwned = ownedPhotoIds.has(offer.myPhotoId);
  const theirOwned = ownedPhotoIds.has(offer.theirPhotoId);
  if (myOwned && !theirOwned) return offer;
  if (theirOwned && !myOwned) {
    return {
      ...offer,
      myPhotoId: offer.theirPhotoId,
      theirPhotoId: offer.myPhotoId,
      myUri: offer.theirUri,
      theirUri: offer.myUri,
    };
  }
  return offer;
}

/** Stack-order helper: viewer on top for rows not pre-oriented (e.g. they_waved). */
export function orderPairForViewer<T extends { photoId: string }>(
  mine: T,
  theirs: T,
  ownPhotoIds: ReadonlySet<string>,
  offerId?: string,
): [viewer: T, other: T] {
  const id = offerId?.replace(/__pad\d+$/, "") ?? "";
  if (
    id.startsWith("preview-inbox-offer-") ||
    id.startsWith("demo-inbox-offer-")
  ) {
    return [mine, theirs];
  }
  if (ownPhotoIds.has(mine.photoId)) return [mine, theirs];
  if (ownPhotoIds.has(theirs.photoId)) return [theirs, mine];
  return [mine, theirs];
}

/** Inbox list tiles after `orientOfferForViewer` — do not ledger-re-sort. */
export function stackOrientedInboxPair<T extends { photoId: string }>(
  mine: T,
  theirs: T,
): [viewer: T, other: T] {
  return [mine, theirs];
}

function time(value: string | null | undefined): number | null {
  if (!value) return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}

/**
 * Newest-first compare for Waves tab strips (and merge).
 * Uses full `Date.parse` millisecond precision (same-minute Waves still order
 * by seconds/ms). Missing timestamps count as OLDEST (far right) — never pin
 * legacy undated Waves to the left. Just-caught rows always carry an explicit
 * catch stamp from accept. Equal ms → stable `id` tiebreak.
 */
export function compareNewestFirst(
  a: { at: string | null | undefined; id: string },
  b: { at: string | null | undefined; id: string },
): number {
  const ta = time(a.at);
  const tb = time(b.at);
  if (ta == null && tb == null) {
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  }
  // Null / missing → oldest (far right). Never treat as newest.
  if (ta == null) return 1;
  if (tb == null) return -1;
  if (tb !== ta) return tb - ta;
  // Same catch ms: live/server rows beat client demo fixtures (Expo preview inbox).
  const aDemo = a.id.startsWith("demo_wave_");
  const bDemo = b.id.startsWith("demo_wave_");
  if (aDemo !== bDemo) return aDemo ? 1 : -1;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/** Shared newest-first sort — Waves caught / Make a wave / mergeWaves. */
export function sortNewestFirst<T extends { id: string }>(
  items: readonly T[],
  atOf: (item: T) => string | null | undefined,
): T[] {
  return [...items].sort((a, b) =>
    compareNewestFirst({ at: atOf(a), id: a.id }, { at: atOf(b), id: b.id }),
  );
}

/** Prefer the later ISO timestamp (legacy helper; strip order uses catch time). */
export function laterTimestamp(
  a: string | null | undefined,
  b: string | null | undefined,
): string | null {
  const ta = time(a);
  const tb = time(b);
  if (ta == null && tb == null) return a ?? b ?? null;
  if (ta == null) return b ?? null;
  if (tb == null) return a ?? null;
  return ta >= tb ? (a as string) : (b as string);
}

/**
 * Prefer the earlier ISO stamp (legacy helper).
 */
export function earlierTimestamp(
  a: string | null | undefined,
  b: string | null | undefined,
): string | null {
  const ta = time(a);
  const tb = time(b);
  if (ta == null && tb == null) return a ?? b ?? null;
  if (ta == null) return b ?? null;
  if (tb == null) return a ?? null;
  return ta <= tb ? (a as string) : (b as string);
}

/**
 * Catch time for merge/upsert.
 * When both sides have a stamp, keep the earlier one so a client "now"
 * (rememberWave / stale cache) cannot outrank the server's mutualAt/createdAt
 * and pin old Waves on the far left. A stamp is kept alone when the other
 * side is missing (optimistic catch-now before /echoes/mine returns).
 */
export function preferServerCatchTime(
  preferred: string | null | undefined,
  fallback: string | null | undefined,
): string | null {
  return earlierTimestamp(preferred, fallback);
}

/**
 * Best formation stamp for strip order / merge.
 * Prefer formedAt (when the Wave was made). Do not prefer photo takenAt here —
 * an old EXIF capture must not push a just-made Wave to the right; callers that
 * have remember-time should pass it into sortWaves.
 */
export function waveCreatedAt(wave: Wave): string | null {
  return wave.formedAt ?? null;
}

/** Legacy fallback when formedAt and remember-time are both missing. */
export function waveTakenAtFallback(wave: Wave): string | null {
  return wave.mine.takenAt ?? wave.theirs.takenAt ?? null;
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

/** Persisted in `seenWaveIds` beside echo ids so cleared pairs stay seen after id remap. */
export const SEEN_WAVE_PAIR_PREFIX = "pair:";

export function seenWavePairToken(pairKey: string): string {
  return `${SEEN_WAVE_PAIR_PREFIX}${pairKey}`;
}

export function isSeenWavePairToken(entry: string): boolean {
  return entry.startsWith(SEEN_WAVE_PAIR_PREFIX);
}

export function waveSeenByList(
  wave: Pick<Wave, "id" | "mine" | "theirs">,
  seen: ReadonlySet<string>,
): boolean {
  if (wave.id && seen.has(wave.id)) return true;
  return seen.has(seenWavePairToken(wavePhotoPairKey(wave)));
}

/** Idempotent append of wave id + photo-pair token for unseen / clear-all. */
export function appendWaveSeenTokens(
  seenIds: readonly string[],
  wave: Pick<Wave, "id" | "mine" | "theirs">,
): string[] {
  const next = [...seenIds];
  const add = (token: string) => {
    if (token && !next.includes(token)) next.push(token);
  };
  add(wave.id);
  add(seenWavePairToken(wavePhotoPairKey(wave)));
  return next;
}

/** Mark every currently unopened Wave seen (clear-all UX + tests). */
export function markUnopenedWavesSeen(
  waves: readonly Wave[],
  seenIds: readonly string[],
  baselineAt: string | null,
): string[] {
  let next = [...seenIds];
  for (const wave of unseenWaves(waves, seenIds, baselineAt)) {
    next = appendWaveSeenTokens(next, wave);
  }
  return next;
}

/** After mergeWaves id remap, carry seen state onto the server echo id. */
export function remapSeenWaveId(
  seenIds: readonly string[],
  fromId: string,
  toId: string,
): string[] {
  if (!fromId || !toId || fromId === toId || !seenIds.includes(fromId)) {
    return [...seenIds];
  }
  if (seenIds.includes(toId)) {
    return seenIds.filter((id) => id !== fromId);
  }
  return seenIds.map((id) => (id === fromId ? toId : id));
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
/**
 * Collapse duplicate rows for the same two photos (optimistic offer id + server
 * echo id after Ripple → Wave). Oldest-first upsert so the newest row wins id.
 */
export function dedupeWavesByPhotoPair(waves: readonly Wave[]): Wave[] {
  if (waves.length <= 1) return [...waves];
  const oldestFirst = [...sortNewestFirst(waves, waveCreatedAt)].reverse();
  let acc: Wave[] = [];
  for (const wave of oldestFirst) {
    acc = upsertWave(acc, wave);
  }
  return acc;
}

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
        // Incoming (usually server / mine) wins over a prior client "now".
        formedAt: preferServerCatchTime(wave.formedAt, prior.formedAt),
        mine: mergeWaveSide(prior.mine, wave.mine),
        theirs: mergeWaveSide(prior.theirs, wave.theirs),
        startedByMe:
          wave.startedByMe !== undefined ? wave.startedByMe : prior.startedByMe,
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
  /**
   * Photo-pair keys (order-independent) that must survive a shorter stale
   * remote list even when the server id remapped before protectIds migrated.
   */
  protectPairKeys?: ReadonlySet<string>;
  /** Fired when a local id is replaced by a remote id for the same photo pair. */
  onIdRemap?: (fromId: string, toId: string) => void;
};

/**
 * Merge a server Waves list into local state. Remote rows win identity; local
 * file URIs and recently formed / viewed local-only rows are kept so a stale
 * `listWaves()` cannot wipe a Wave that just appeared in Waves caught / map.
 *
 * Hard floor: never wholesale-replace with a shorter/older remote snapshot for
 * just-made or protected Waves (Chris: Waves-caught row vanishes after make).
 */
export function mergeWaves(
  local: readonly Wave[],
  remote: readonly Wave[],
  nowMs: number = Date.now(),
  options?: MergeWavesOptions,
): Wave[] {
  const byId = new Map<string, Wave>();
  const pairToId = new Map<string, string>();
  const protectIds = new Set<string>(options?.protectIds ?? []);
  const protectPairKeys = new Set<string>(options?.protectPairKeys ?? []);
  const rememberedAt = options?.rememberedAtById;
  const onIdRemap = options?.onIdRemap;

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
    if (priorId && priorId !== wave.id) {
      byId.delete(priorId);
      // Migrate protection onto the server id so the next stale sync cannot
      // drop the remapped row (prior protectIds still named the local temp id).
      if (protectIds.has(priorId)) {
        protectIds.add(wave.id);
        protectIds.delete(priorId);
      }
      protectPairKeys.add(pair);
      onIdRemap?.(priorId, wave.id);
    }
    byId.set(wave.id, {
      id: wave.id,
      // Remote mutualAt/createdAt always beats a local remember/"now" stamp.
      formedAt: preferServerCatchTime(wave.formedAt, prior?.formedAt),
      mine: mergeWaveSide(prior?.mine, wave.mine),
      theirs: mergeWaveSide(prior?.theirs, wave.theirs),
      startedByMe:
        wave.startedByMe !== undefined ? wave.startedByMe : prior?.startedByMe,
    });
    pairToId.set(pair, wave.id);
  }

  for (const [id, wave] of [...byId.entries()]) {
    if (remoteIds.has(id) || remotePairs.has(wavePhotoPairKey(wave))) continue;
    const pair = wavePhotoPairKey(wave);
    const remembered = rememberedAt?.get(id);
    const formed = time(wave.formedAt);
    const anchor = remembered ?? formed ?? nowMs;
    const age = nowMs - anchor;
    const protectedKeep = protectIds.has(id) && age <= PROTECTED_WAVE_KEEP_MS;
    const pairKeep = protectPairKeys.has(pair) && age <= PROTECTED_WAVE_KEEP_MS;
    const recentKeep = age <= LOCAL_WAVE_GRACE_MS;
    // Shorter stale remote: never drop a just-made / protected local-only row.
    if (!protectedKeep && !pairKeep && !recentKeep) byId.delete(id);
  }

  const merged = sortWaves([...byId.values()], rememberedAt);

  // Absolute floor against wholesale shorter replacement: if remote omitted
  // every protected/recent local and somehow none survived the loop above,
  // re-attach them. Defensive — the loop already keeps them; this catches
  // future regressions of the keep predicates.
  if (remote.length < local.length) {
    const have = new Set(merged.map((w) => w.id));
    const restored: Wave[] = [...merged];
    for (const wave of local) {
      if (have.has(wave.id) || remoteIds.has(wave.id)) continue;
      if (remotePairs.has(wavePhotoPairKey(wave))) continue;
      const remembered = rememberedAt?.get(wave.id);
      const formed = time(wave.formedAt);
      const anchor = remembered ?? formed ?? nowMs;
      const age = nowMs - anchor;
      const keep =
        (protectIds.has(wave.id) && age <= PROTECTED_WAVE_KEEP_MS) ||
        (protectPairKeys.has(wavePhotoPairKey(wave)) && age <= PROTECTED_WAVE_KEEP_MS) ||
        age <= LOCAL_WAVE_GRACE_MS;
      if (keep) {
        restored.push(wave);
        have.add(wave.id);
      }
    }
    if (restored.length !== merged.length) {
      return sortWaves(restored, rememberedAt);
    }
  }

  return merged;
}

/**
 * Newest first (left) → oldest last (right) by when the Wave was caught/formed.
 * Primary key: formedAt (server mutualAt / echo createdAt). Remember-time is
 * intentionally ignored for strip order — opening an old Wave used to stamp
 * rememberedAt=now and pin it far left. Photo takenAt is last resort only.
 * `rememberedAtById` is accepted for call-site compat but not used for sort.
 */
export function sortWaves(
  waves: readonly Wave[],
  _rememberedAtById?: ReadonlyMap<string, number> | null,
): Wave[] {
  void _rememberedAtById;
  return sortNewestFirst(waves, (w) => {
    if (w.formedAt) return w.formedAt;
    return waveTakenAtFallback(w);
  });
}

/** Newest first for Make a wave (received Ripples). Missing createdAt → leftmost. */
export function sortOffers(offers: readonly Offer[]): Offer[] {
  return sortNewestFirst(offers, (o) => o.createdAt);
}

/**
 * True when a mutual Wave should increment tab badges and show the new-Wave mark.
 * When you accept a received Ripple on this phone you were the second voter
 * (`startedByMe === false`) — not a push-style arrival from the other device.
 */
export function waveEligibleForUnreadNotification(
  wave: Pick<Wave, "startedByMe">,
): boolean {
  return wave.startedByMe !== false;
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
      if (!waveEligibleForUnreadNotification(wave)) return false;
      if (waveSeenByList(wave, seen)) return false;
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
 * Persisted `revealedIds` must stay in sync so the ceremony never double-plays
 * for the same id when opened with reveal=1 from Waves.
 */
export function shouldRevealWave(
  waveId: string,
  revealedIds: readonly string[],
): boolean {
  return Boolean(waveId) && !revealedIds.includes(waveId);
}

/**
 * Mutual Waves that still need the reveal ceremony, oldest first.
 * Same baseline rule as `unseenWaves`: pre-baseline Waves skip the ceremony.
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

/**
 * True when the Wave screen was opened from a list (Waves / map / Account) so
 * the caught-Wave "new" badge should clear. Match-after-accept and other
 * arrivals play the ceremony but keep the badge until a list open.
 */
export function waveOpenClearsNewBadge(fromTab: string | undefined): boolean {
  return fromTab === "waves" || fromTab === "map" || fromTab === "account";
}

/** Idempotent append for a revealed Wave id. */
export function withRevealedWaveId(
  revealedIds: readonly string[],
  waveId: string,
): string[] {
  if (!waveId || revealedIds.includes(waveId)) return [...revealedIds];
  return [...revealedIds, waveId];
}
