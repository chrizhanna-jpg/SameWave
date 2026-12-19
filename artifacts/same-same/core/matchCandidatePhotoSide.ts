import {
  needsAuthPhotoImageUrl,
  resolvePrefetchImageUrl,
} from "@/core/authenticatedImagePrefetch";
import { deckPreviewUrlFromDisplay } from "@/core/photoBlurPreview";
import type { Candidate } from "@/core/types";

export type MatchCandidatePhotoSide = {
  uri: string | null;
  ownPhotoId?: string;
  /** API-inlined deck preview (`data:image/...`) — paints before HD. */
  inlinePreviewUri?: string | null;
};

/** How Match bottom should load a live candidate (not sample / inbox fixture). */
export function matchCandidatePhotoSide(row: Candidate): MatchCandidatePhotoSide {
  const inlinePreviewUri =
    typeof row.previewUri === "string" && row.previewUri.trim().length > 0
      ? row.previewUri.trim()
      : null;
  const rowUri = row.uri?.trim() || null;
  if (!rowUri) {
    return { uri: null, ownPhotoId: row.id, inlinePreviewUri };
  }
  const abs = resolvePrefetchImageUrl(rowUri);
  if (needsAuthPhotoImageUrl(abs)) {
    return { uri: null, ownPhotoId: row.id, inlinePreviewUri };
  }
  return { uri: rowUri, inlinePreviewUri };
}

function inlineDataPreview(row: Candidate): string | null {
  const raw = typeof row.previewUri === "string" ? row.previewUri.trim() : "";
  return raw.startsWith("data:") ? raw : null;
}

/**
 * Pass hold / outgoing stack: paint public deck-preview or data:inline only.
 * Never resolves `/api/photos/.../image` for a card the voter already passed
 * (server returns 401 while the UI still composites the outgoing layer).
 */
export function matchCandidateBlurHoldSide(row: Candidate): MatchCandidatePhotoSide {
  const inlinePreviewUri = inlineDataPreview(row);
  const rowUri = row.uri?.trim() || null;
  if (!rowUri) {
    const preview = inlinePreviewUri ?? deckPreviewUrlFromDisplay(null, row.id);
    if (preview) {
      return {
        uri: inlinePreviewUri ? null : preview,
        inlinePreviewUri,
        ownPhotoId: undefined,
      };
    }
    return { uri: null, ownPhotoId: undefined, inlinePreviewUri };
  }
  const abs = resolvePrefetchImageUrl(rowUri);
  if (needsAuthPhotoImageUrl(abs)) {
    const preview = inlinePreviewUri ?? deckPreviewUrlFromDisplay(rowUri, row.id);
    if (preview) {
      return {
        uri: inlinePreviewUri ? null : preview,
        inlinePreviewUri,
        ownPhotoId: undefined,
      };
    }
    return { uri: null, ownPhotoId: row.id, inlinePreviewUri };
  }
  return { uri: rowUri, ownPhotoId: undefined, inlinePreviewUri };
}