import type { Backend, ImageSource } from "@/backend/types";

const sourceCache = new Map<string, Promise<ImageSource>>();

/** One in-flight `photoSource` per id — Match swaps reuse the same authed URL. */
export function cachedPhotoSource(
  backend: Backend,
  photoId: string,
): Promise<ImageSource> {
  const key = photoId.trim();
  const existing = sourceCache.get(key);
  if (existing) return existing;
  const next = backend.photoSource(key);
  sourceCache.set(key, next);
  next.catch(() => {
    if (sourceCache.get(key) === next) sourceCache.delete(key);
  });
  return next;
}

/** Test-only — clears the module cache between cases. */
export function clearCachedPhotoSourceForTests(): void {
  sourceCache.clear();
}