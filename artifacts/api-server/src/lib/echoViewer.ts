/**
 * Viewer-relative Wave / Ripple card helpers.
 *
 * Photo ownership comes from `photos.user_id`, not the denormalised
 * `echoes.user_low_id` / `user_high_id` slots. Live rows can have those
 * slots swapped relative to the photo owners (photo-id order vs user-id
 * order), which used to put the other person's photo in `mine`.
 *
 * `startedByMe` is who sent the first Ripple on the pair. Inbox accept
 * (`POST /echoes/:id/respond`) historically wrote only the initiator's
 * vote, so a missing second vote still identifies the initiator.
 */

export function isoOrNull(v: unknown): string | null {
  if (v == null) return null;
  const d = v instanceof Date ? v : new Date(String(v));
  const ms = d.getTime();
  return Number.isFinite(ms) ? d.toISOString() : null;
}

function asUserId(v: unknown): string {
  return typeof v === "string" ? v.trim() : v == null ? "" : String(v).trim();
}

/**
 * True when the low photo belongs to `meId`. Prefers `photos.user_id`;
 * falls back to denormalised `user_low_id` only when photo owners are absent.
 */
export function viewerOwnsLowPhoto(
  row: Record<string, unknown>,
  meId: string,
): boolean {
  const lowOwner = asUserId(row.lowPhotoUserId);
  const highOwner = asUserId(row.highPhotoUserId);
  if (lowOwner && lowOwner === meId) return true;
  if (highOwner && highOwner === meId) return false;
  if (lowOwner && highOwner) {
    // Viewer is not a photo owner (Planet "all waves" framing). Keep the
    // low photo on `mine` so the pair stays stable.
    return true;
  }
  return asUserId(row.userLowId) === meId;
}

export function pairPhotoOwners(row: Record<string, unknown>): {
  lowOwner: string;
  highOwner: string;
} {
  const lowOwner = asUserId(row.lowPhotoUserId) || asUserId(row.userLowId);
  const highOwner = asUserId(row.highPhotoUserId) || asUserId(row.userHighId);
  return { lowOwner, highOwner };
}

/**
 * Who offered the first same-vote on this pair, from the requesting user's
 * point of view.
 *
 * Both vote timestamps present: earlier vote wins; equal timestamps fall
 * back to `firstRippleUserId`.
 * Only one pair vote (historical inbox accept): that voter initiated.
 * Neither pair vote: fall back to `firstRippleUserId` when it is set.
 */
export function startedByMeFromVoteRows(
  row: Record<string, unknown>,
  meId: string,
  firstRippleUserId?: string | null,
): boolean | null {
  const myAt = isoOrNull(row.mySameVoteAt);
  const theirAt = isoOrNull(row.theirSameVoteAt);
  const tMine = myAt ? Date.parse(myAt) : NaN;
  const tTheirs = theirAt ? Date.parse(theirAt) : NaN;
  const mineOk = Number.isFinite(tMine);
  const theirsOk = Number.isFinite(tTheirs);

  if (mineOk && theirsOk) {
    if (tMine < tTheirs) return true;
    if (tTheirs < tMine) return false;
    if (firstRippleUserId) return firstRippleUserId === meId;
    return null;
  }
  if (mineOk && !theirsOk) return true;
  if (!mineOk && theirsOk) return false;
  if (firstRippleUserId) return firstRippleUserId === meId;
  return null;
}

/** Pick my/their photo ids from photo owners, with denorm fallback. */
export function pairPhotoIdsForUser(
  input: {
    photoLowId: string;
    photoHighId: string;
    userLowId: string;
    userHighId: string;
    lowPhotoUserId?: string | null;
    highPhotoUserId?: string | null;
  },
  meId: string,
): { myPhotoId: string; theirPhotoId: string; otherUserId: string } {
  const lowOwner = (input.lowPhotoUserId ?? "").trim() || input.userLowId;
  const highOwner = (input.highPhotoUserId ?? "").trim() || input.userHighId;
  if (lowOwner === meId) {
    return {
      myPhotoId: input.photoLowId,
      theirPhotoId: input.photoHighId,
      otherUserId: highOwner || input.userHighId,
    };
  }
  if (highOwner === meId) {
    return {
      myPhotoId: input.photoHighId,
      theirPhotoId: input.photoLowId,
      otherUserId: lowOwner || input.userLowId,
    };
  }
  const mineIsLow = input.userLowId === meId;
  return {
    myPhotoId: mineIsLow ? input.photoLowId : input.photoHighId,
    theirPhotoId: mineIsLow ? input.photoHighId : input.photoLowId,
    otherUserId: mineIsLow ? input.userHighId : input.userLowId,
  };
}
