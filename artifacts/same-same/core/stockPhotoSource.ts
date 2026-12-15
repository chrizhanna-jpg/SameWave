/**
 * Curated stock / seed rows in the Match deck — not real member uploads.
 * Keep in sync with artifacts/api-server/src/lib/stockPhotoCdn.ts (Unsplash CDN).
 */

export const STOCK_PHOTO_ID_RE = /^(stock_|atlas_global_seed_)/i;

/** Hostnames used only for the Unsplash stock pool (not user R2 / API images). */
export const STOCK_PHOTO_URI_HOSTS = new Set(["images.unsplash.com"]);

export function stockPhotoUriHost(uri: string): string | null {
  const trimmed = uri.trim();
  if (!/^https?:\/\//i.test(trimmed)) return null;
  try {
    return new URL(trimmed).hostname.toLowerCase();
  } catch {
    return null;
  }
}

export function isStockPhotoUri(uri: string): boolean {
  const host = stockPhotoUriHost(uri);
  return host !== null && STOCK_PHOTO_URI_HOSTS.has(host);
}

export function isStockPhotoId(id: string): boolean {
  return STOCK_PHOTO_ID_RE.test(id.trim());
}

export function isStockOrDemoPhoto(candidate: { id: string; uri: string }): boolean {
  if (isStockPhotoId(candidate.id)) return true;
  return isStockPhotoUri(candidate.uri);
}