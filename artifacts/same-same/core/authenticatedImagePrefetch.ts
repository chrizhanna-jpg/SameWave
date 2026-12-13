const HOSTED_API = "https://samewave.onrender.com";

function prefetchApiOrigin(): string {
  const local =
    typeof __DEV__ !== "undefined" && __DEV__
      ? (process.env.EXPO_PUBLIC_DEV_API_URL ?? "").trim().replace(/\/+$/, "")
      : "";
  if (local) return local;
  const direct = (process.env.EXPO_PUBLIC_API_URL ?? process.env.EXPO_PUBLIC_HOSTED_API_URL ?? "")
    .trim()
    .replace(/\/+$/, "");
  if (direct) return direct;
  const domain = (process.env.EXPO_PUBLIC_DOMAIN ?? "")
    .trim()
    .replace(/^https?:\/\//, "")
    .replace(/\/+$/, "");
  return domain ? `https://${domain}` : HOSTED_API;
}

/** Authed SameWave photo stream — must use the same Bearer headers as `Photo`. */
export function needsAuthPhotoImageUrl(url: string): boolean {
  return /\/api\/photos\/[^/?#]+\/image/i.test(url);
}

export function resolvePrefetchImageUrl(uri: string): string {
  const trimmed = uri.trim();
  if (/^https?:/i.test(trimmed)) return trimmed;
  const origin = prefetchApiOrigin().replace(/\/+$/, "");
  return trimmed.startsWith("/") ? `${origin}${trimmed}` : trimmed;
}