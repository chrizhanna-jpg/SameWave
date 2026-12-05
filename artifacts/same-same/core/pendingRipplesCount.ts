import { isDemoOfferId } from "@/core/demoInbox";
import { isPreviewOfferId } from "@/core/sampleOffers";
import type { Offer, Wave } from "@/core/types";
import { findWaveByPhotos } from "@/core/waves";

/** Inbox Ripples still awaiting Wave-back or dismiss — excludes mutual pairs. */
export function pendingRipplesCount(
  offers: readonly Offer[],
  waves: readonly Wave[],
): number {
  return offers.filter((offer) => {
    if (isPreviewOfferId(offer.id) || isDemoOfferId(offer.id)) return true;
    return !findWaveByPhotos(waves, offer.myPhotoId, offer.theirPhotoId);
  }).length;
}