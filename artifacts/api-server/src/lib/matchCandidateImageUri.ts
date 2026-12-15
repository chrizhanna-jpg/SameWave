import { stockPhotoCdnUrl } from "./stockPhotoCdn";
import { preferredImageKey, resolveServedImageUri } from "./r2PhotoStore";

/** Build 72+ sends this to opt into public R2 display URLs on Match candidates. */
export const DIRECT_CANDIDATE_IMAGES_HEADER = "x-samewave-direct-images";

export function wantsDirectCandidateImages(
  headers: Record<string, string | string[] | undefined> | undefined,
): boolean {
  const raw =
    headers?.[DIRECT_CANDIDATE_IMAGES_HEADER] ??
    headers?.["X-SameWave-Direct-Images"];
  const v = Array.isArray(raw) ? raw[0] : raw;
  return String(v ?? "").trim() === "1";
}

export function relativePhotoImagePath(photoId: string): string {
  return `/api/photos/${encodeURIComponent(photoId)}/image`;
}

export type MatchCandidateImageUriInput = {
  photoId: string;
  directImages: boolean;
  displayKey: string | null;
  originalKey: string | null;
  mimeType: string | null;
  /** Stock CDN width; candidates use 960. */
  stockWidth?: number;
};

/**
 * Match /photos/candidates `uri` field. Stock always uses Unsplash CDN.
 * Real uploads with R2 keys use the public URL only when `directImages`
 * is true (build 72+); older builds keep the authed relative proxy path.
 */
export function resolveMatchCandidatePhotoUri(
  input: MatchCandidateImageUriInput,
): string {
  const id = input.photoId.trim();
  const stockWidth = input.stockWidth ?? 960;
  const cdnUri = stockPhotoCdnUrl(id, stockWidth);
  if (cdnUri) return cdnUri;

  if (input.directImages) {
    const mimeType =
      typeof input.mimeType === "string" && input.mimeType.trim().length > 0
        ? input.mimeType.trim()
        : null;
    const publicDisplayUri = resolveServedImageUri({
      objectKey: preferredImageKey(input.displayKey, input.originalKey),
      mimeType,
    });
    if (publicDisplayUri) return publicDisplayUri;
  }

  return relativePhotoImagePath(id);
}