/**
 * Canonical Feeling ids from artifacts/same-same/data/emotions.ts.
 * Keep in sync when the app list changes — validated on POST /photos.
 */
export const ALLOWED_EMOTIONS = new Set([
  "joy",
  "fun",
  "overjoyed",
  "love",
  "caring",
  "romance",
  "passion",
  "hope",
  "gratitude",
  "pride",
  "wonder",
  "awe",
  "calm",
  "relaxing",
  "rest",
  // tired: accepted here once this rebuild reaches main / the API deploys;
  // until then live POST /photos still drops unknown emotions (same as awe).
  "tired",
  "sad",
  "lonely",
  "grief",
  "heartbroken",
  "longing",
  "scared",
  "anger",
  "stress",
  "stressful",
  "intense",
  "fear",
  "weird",
]);

export function normalizeEmotion(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const v = raw.trim().toLowerCase();
  return ALLOWED_EMOTIONS.has(v) ? v : null;
}
