import {
  needsAuthPhotoImageUrl,
  resolvePrefetchImageUrl,
} from "@/core/authenticatedImagePrefetch";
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