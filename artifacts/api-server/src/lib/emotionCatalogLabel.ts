/**
 * Feeling id → label for moderator dashboard copy.
 * Uses catalog_feelings seed fallback — kept in sync via feelingsCatalog.test.ts.
 */
import { feelingsCatalogFallbackSeed } from "./feelingsCatalog";

const EMOTION_LABELS: Record<string, string> = Object.fromEntries(
  feelingsCatalogFallbackSeed.map((row) => [row.id, row.label] as const),
);

export function emotionCatalogLabel(id: string | null | undefined): string | null {
  if (!id) return null;
  const key = id.trim().toLowerCase();
  if (!key) return null;
  return EMOTION_LABELS[key] ?? null;
}