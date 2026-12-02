/**
 * Sticky inbox session for Match opened from Waves → Make a wave.
 *
 * Accepting an offer removes it from `offers` immediately. If Match treats
 * `inboxDecision` as `offerId && liveOffer`, that flip re-runs the candidate
 * deck loader and paints the empty-state card ("no photos to match") while
 * the Wave ceremony should open instead. Keep a snapshot of the offer for the
 * lifetime of this Match route so Offer a Wave never falls into capture→Match.
 */

import type { Offer } from "./types";

export type InboxOfferSnapshot = Pick<
  Offer,
  | "id"
  | "myPhotoId"
  | "theirPhotoId"
  | "myUri"
  | "theirUri"
  | "createdAt"
  | "theirTopic"
  | "theirEmotion"
  | "theirCountryCode"
>;

/**
 * Prefer the live offer; otherwise reuse the snapshot while the same offerId
 * stays on the route (post-accept / brief hydrate gap).
 */
export function resolveStickyInboxOffer(input: {
  offerId: string | null | undefined;
  live: InboxOfferSnapshot | null | undefined;
  snapshot: InboxOfferSnapshot | null | undefined;
}): InboxOfferSnapshot | null {
  const offerId = input.offerId?.trim() || "";
  if (!offerId) return null;
  if (input.live && input.live.id === offerId) return input.live;
  if (input.snapshot && input.snapshot.id === offerId) return input.snapshot;
  return null;
}

/** True while this Match route is an inbox decision (Make a wave), sticky. */
export function isInboxDecisionRoute(
  offerId: string | null | undefined,
  stickyOffer: InboxOfferSnapshot | null | undefined,
): boolean {
  const id = offerId?.trim() || "";
  return Boolean(id && stickyOffer && stickyOffer.id === id);
}

/**
 * Candidate deck must never load on an inbox Match route — even after the
 * offer row is gone — and never after the session already finished.
 */
export function shouldSkipMatchCandidateFetch(input: {
  offerId: string | null | undefined;
  finished: boolean;
}): boolean {
  if (input.finished) return true;
  return Boolean(input.offerId?.trim());
}

/**
 * Wave id to open after Offer a Wave. Live accept pins an optimistic Wave
 * whose id equals the offer id; preview fixtures use a dedicated id.
 */
export function waveIdAfterInboxAccept(input: {
  offerId: string;
  previewWaveId: string | null;
  formedWaveId: string | null;
}): string {
  if (input.previewWaveId) return input.previewWaveId;
  if (input.formedWaveId) return input.formedWaveId;
  return input.offerId;
}
