import { Image } from "expo-image";

import type { ImageSource } from "@/backend/types";
import {
  needsAuthPhotoImageUrl,
  resolvePrefetchImageUrl,
} from "@/core/authenticatedImagePrefetch";

/** Warm expo-image disk/memory cache; skips authed URLs when headers are missing. */
export function prefetchExpoImageUrl(
  uri: string,
  headers?: Record<string, string> | null,
): void {
  if (!uri?.trim()) return;
  const abs = resolvePrefetchImageUrl(uri);
  if (!/^https?:/i.test(abs)) return;
  if (needsAuthPhotoImageUrl(abs)) {
    if (!headers?.Authorization) return;
    void Image.prefetch(abs, { headers, cachePolicy: "memory-disk" });
    return;
  }
  void Image.prefetch(abs, { cachePolicy: "memory-disk" });
}

export function prefetchImageSource(source: ImageSource): void {
  prefetchExpoImageUrl(source.uri, source.headers);
}