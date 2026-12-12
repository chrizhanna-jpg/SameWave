/**
 * Top ("yours") photo for Ripples received → Match / Make a wave tiles.
 *
 * Chris (30 Nov): top briefly flashed the LAST camera capture before the real
 * photo. Root cause: while the inbox offer was still hydrating, Match fell back
 * to `ripples[0]` / latest `localUri`. Received-ripple tops must never read
 * unrelated local capture state — only the offer's own photo id (route or
 * card) and that id's server/local owner.
 */
import type { Offer, Ripple } from "./types";
import { orientOfferForViewer } from "./waves";
import { traceWavePhoto } from "./wavePhotoTrace";

export type InboxTopRipple = Pick<Ripple, "photoId" | "localUri">;

export type InboxTopResolved = {
  /** Intended photo id for the top slot (never the latest capture by default). */
  photoId: string | null;
  /**
   * Display URI. Local file only when it belongs to `photoId`. Never a
   * different Ripple's capture. Null → caller should fetch by photoId or show
   * a neutral placeholder (no previous bitmap).
   */
  uri: string | null;
  /** True when we intentionally withhold a source (awaiting offer / no id). */
  withhold: boolean;
  /** Why this uri/id was chosen — for preview Metro traces. */
  detail: string;
};

function isLocalCaptureUri(uri: string | null | undefined): boolean {
  return Boolean(uri && /^(file|content):/i.test(uri));
}

/** Server / CDN / data URIs are fine on the inbox card; local captures are not, unless owned. */
export function isSafeInboxNetworkUri(uri: string | null | undefined): boolean {
  if (!uri) return false;
  if (isLocalCaptureUri(uri)) return false;
  return /^(https?:\/\/|data:image\/|\/api\/photos\/)/i.test(uri);
}

/**
 * Resolve the top slot for a Ripples-received open (offerId in route) or tile.
 */
export function resolveInboxTopPhoto(input: {
  offerId: string | null | undefined;
  offer: Pick<Offer, "id" | "myPhotoId" | "myUri" | "theirPhotoId" | "theirUri"> | null | undefined;
  /** Route `photoId` from Make a wave → Match (the viewer's photo on this offer). */
  routePhotoId: string | null | undefined;
  ripples: readonly InboxTopRipple[];
  ownPhotoIds: ReadonlySet<string>;
  /** Bundled / thumb uri helper result (may be file for preview fixtures). */
  thumbUri?: string | null;
}): InboxTopResolved {
  const offerId = input.offerId?.trim() || "";
  const routePhotoId = input.routePhotoId?.trim() || "";
  const raw = input.offer ?? null;
  const offer =
    raw && raw.id
      ? orientOfferForViewer(raw as Offer, input.ownPhotoIds)
      : null;

  // Viewer photo id: oriented offer → route param. NEVER ripples[0] / latest capture.
  const photoId = offer?.myPhotoId || routePhotoId || null;

  if (offerId && !photoId) {
    // Offer id present but we do not yet know which photo — withhold everything
    // so the last camera bitmap cannot paint for one frame.
    const resolved: InboxTopResolved = {
      photoId: null,
      uri: null,
      withhold: true,
      detail: "awaiting-offer-photoId",
    };
    traceInboxTop("resolve", resolved, offerId);
    return resolved;
  }

  if (!photoId) {
    const resolved: InboxTopResolved = {
      photoId: null,
      uri: null,
      withhold: true,
      detail: "no-photoId",
    };
    traceInboxTop("resolve", resolved, offerId || null);
    return resolved;
  }

  const ownedLocal =
    input.ripples.find((r) => r.photoId === photoId)?.localUri ?? null;
  const safeOwnedLocal =
    ownedLocal && isLocalCaptureUri(ownedLocal) ? ownedLocal : null;
  const safeOfferUri = isSafeInboxNetworkUri(offer?.myUri) ? (offer?.myUri ?? null) : null;
  const safeThumb = isSafeInboxNetworkUri(input.thumbUri)
    ? (input.thumbUri ?? null)
    : // Preview fixtures may pass bundled file uris bound to the offer — only
      // accept a local thumb when we already know photoId from the offer/route.
      offer && input.thumbUri && isLocalCaptureUri(input.thumbUri)
      ? input.thumbUri
      : null;

  // Prefer on-device file for THIS photo id (fast), then server card uri, then thumb.
  const uri = safeOwnedLocal ?? safeOfferUri ?? safeThumb ?? null;
  const resolved: InboxTopResolved = {
    photoId,
    uri,
    withhold: false,
    detail: safeOwnedLocal
      ? "owned-local"
      : safeOfferUri
        ? "offer-network"
        : safeThumb
          ? "thumb"
          : "fetch-by-id",
  };
  traceInboxTop("resolve", resolved, offerId || null);
  return resolved;
}

function traceInboxTop(
  source: string,
  resolved: InboxTopResolved,
  offerId: string | null,
): void {
  const uri = resolved.uri;
  const looksLikeCapture = isLocalCaptureUri(uri);
  traceWavePhoto(`inboxTop.${source}`, {
    waveId: offerId,
    minePhotoId: resolved.photoId,
    uri,
    detail: `${resolved.detail} withhold=${resolved.withhold} captureUri=${looksLikeCapture}`,
    // Reject when a local capture would show without being the owned photo path.
    rejected: Boolean(resolved.withhold === false && looksLikeCapture && resolved.detail !== "owned-local" && resolved.detail !== "thumb"),
  });
}

/** Strip local capture URIs from Make a wave list thumbs — server id/url only. */
export function inboxListTopUri(
  offer: Pick<Offer, "id" | "myPhotoId" | "myUri" | "theirPhotoId" | "theirUri">,
  ownPhotoIds: ReadonlySet<string>,
): string | null {
  const oriented = offer.id
    ? orientOfferForViewer(offer as Offer, ownPhotoIds)
    : (offer as Offer);
  return isSafeInboxNetworkUri(oriented.myUri) ? (oriented.myUri ?? null) : null;
}
