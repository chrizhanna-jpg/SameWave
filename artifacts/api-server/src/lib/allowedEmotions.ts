/**
 * Feeling ids accepted on POST /photos — from catalog_feelings when loaded,
 * else the hardcoded list in feelingsCatalogSeed.json (synced with emotions.ts).
 */
import { peekActiveFeelingIds } from "./feelingsCatalogActive";
import { feelingsCatalogFallbackSeed } from "./feelingsCatalog";

/** Built-in fallback when catalog_feelings has not been loaded yet. */
export const ALLOWED_EMOTIONS = new Set(
  feelingsCatalogFallbackSeed
    .filter((row) => row.active !== false)
    .map((row) => row.id),
);

export function normalizeEmotion(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const v = raw.trim().toLowerCase();
  const active = peekActiveFeelingIds();
  if (active.size > 0) {
    return active.has(v) ? v : null;
  }
  if (ALLOWED_EMOTIONS.has(v)) return v;
  return null;
}