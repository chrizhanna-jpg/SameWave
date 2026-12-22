/**
 * Waves → Match (Make a wave) → Offer a Wave: keep navigation on the Wave
 * ceremony/detail route — never flash the Waves tab or resurrect Match chrome.
 */

import type { Wave } from "./types";
import { findWaveByPhotos } from "./waves";

/** Bundle / Play closed-test regression marker — Build 82. */
export const BUILD_82_SHIP_MARKER = "samewave-build-82-clean-wave-accept-flow";

const ACCEPT_FLIGHT_TTL_MS = 120_000;

export type InboxAcceptFlight = {
  offerId: string;
  myPhotoId: string;
  theirPhotoId: string;
  startedAtMs: number;
};

let acceptFlight: InboxAcceptFlight | null = null;

export function beginInboxAcceptFlight(input: {
  offerId: string;
  myPhotoId: string;
  theirPhotoId: string;
  nowMs?: number;
}): void {
  const offerId = input.offerId.trim();
  if (!offerId) return;
  acceptFlight = {
    offerId,
    myPhotoId: input.myPhotoId,
    theirPhotoId: input.theirPhotoId,
    startedAtMs: input.nowMs ?? Date.now(),
  };
}

export function clearInboxAcceptFlight(offerId?: string): void {
  if (!acceptFlight) return;
  if (offerId && offerId.trim() !== acceptFlight.offerId) return;
  acceptFlight = null;
}

export function peekInboxAcceptFlight(): InboxAcceptFlight | null {
  if (!acceptFlight) return null;
  if (Date.now() - acceptFlight.startedAtMs > ACCEPT_FLIGHT_TTL_MS) {
    acceptFlight = null;
    return null;
  }
  return acceptFlight;
}

export function isInboxAcceptInFlight(offerId: string): boolean {
  const flight = peekInboxAcceptFlight();
  return Boolean(flight && flight.offerId === offerId.trim());
}

/** Stale listOffers must not put the accepted row back while we leave Match for Wave. */
export function shouldSuppressInboxOfferFromSync(offerId: string): boolean {
  const flight = peekInboxAcceptFlight();
  return Boolean(flight && flight.offerId === offerId.trim());
}

/**
 * Route id is often the offer id (optimistic Wave). After merge id remap the
 * echo id differs — resolve by the pinned photo pair until flight clears.
 */
export function findWaveForInboxRoute(
  waves: readonly Wave[],
  routeId: string,
): Wave | null {
  const id = routeId.trim();
  if (!id) return null;
  const direct = waves.find((w) => w.id === id) ?? null;
  if (direct) return direct;
  const flight = peekInboxAcceptFlight();
  if (!flight || flight.offerId !== id) return null;
  return findWaveByPhotos(waves, flight.myPhotoId, flight.theirPhotoId);
}

/** Ceremony from Make a wave — badge rules use empty from; close must not router.back() to Match. */
export function waveOpenedFromInboxAccept(fromTab: string | undefined): boolean {
  const from = (fromTab ?? "").trim();
  return from === "";
}