/**
 * Resolve / sanitize the top ("mine") photo URI for a Wave.
 *
 * Bleed class: a newly taken capture's file:// URI was written onto an
 * unrelated Wave's mine slot (Match rememberWave / sticky preferWaveUri /
 * ceremony overlay). Ownership is decided by which Ripple holds that localUri.
 */
import type { Ripple, Wave } from "./types";
import { preferWaveUri } from "./waves";

export type RippleUriRow = Pick<Ripple, "photoId" | "localUri">;

/**
 * True when `uri` is safe to show for `photoId`.
 * - https / data / unknown paths: allowed (no local owner).
 * - file/content paths that appear as some Ripple's localUri: only if that
 *   Ripple's photoId matches.
 */
export function uriBelongsToPhoto(
  uri: string | null | undefined,
  photoId: string,
  ripples: readonly RippleUriRow[],
): boolean {
  if (!uri || !photoId) return false;
  if (!/^(file|content):/i.test(uri)) return true;
  const owner = ripples.find((r) => r.localUri === uri);
  if (!owner) return true;
  return owner.photoId === photoId;
}

/** Local Ripple file for this photo id only — never ripples[0] / latest. */
export function localUriForPhotoId(
  photoId: string,
  ripples: readonly RippleUriRow[],
): string | null {
  if (!photoId) return null;
  const row = ripples.find((r) => r.photoId === photoId);
  return row?.localUri ?? null;
}

/**
 * Display URI for a Wave's top (mine) slot.
 * Prefer the matching Ripple's on-device file; never a file owned by another photo.
 */
export function resolveWaveMineDisplayUri(
  wave: Pick<Wave, "mine">,
  ripples: readonly RippleUriRow[],
): string | null {
  const photoId = wave.mine.photoId;
  const local = localUriForPhotoId(photoId, ripples);
  if (local) return local;
  const remote = wave.mine.uri;
  if (uriBelongsToPhoto(remote, photoId, ripples)) return remote ?? null;
  return null;
}

/**
 * Candidate overlay when remembering a formed Wave after Match.
 * Accepts `candidateUri` only when it belongs to `minePhotoId`.
 */
export function pinMineUriForRemember(
  minePhotoId: string,
  candidateUri: string | null | undefined,
  fallbackUri: string | null | undefined,
  ripples: readonly RippleUriRow[],
): string | null {
  const local = localUriForPhotoId(minePhotoId, ripples);
  const safeFallback =
    fallbackUri && uriBelongsToPhoto(fallbackUri, minePhotoId, ripples)
      ? fallbackUri
      : null;
  if (candidateUri && uriBelongsToPhoto(candidateUri, minePhotoId, ripples)) {
    return preferWaveUri(candidateUri, local ?? safeFallback);
  }
  if (local) return preferWaveUri(local, safeFallback);
  return safeFallback;
}

/**
 * Drop a sticky wrong file:// from merge when another Ripple owns that path.
 */
export function sanitizeMineUriOnMerge(
  photoId: string,
  uri: string | null | undefined,
  ripples: readonly RippleUriRow[],
): string | null {
  if (!uri) return null;
  if (uriBelongsToPhoto(uri, photoId, ripples)) return uri;
  return null;
}
