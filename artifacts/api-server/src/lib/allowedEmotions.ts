/**
 * Canonical Feeling ids from artifacts/same-same/data/emotions.ts.
 * Keep in sync when the app list changes — validated on POST /photos.
 * Moderator extras from catalog_emotions are accepted via peekActiveExtraEmotionIds.
 */
import { peekActiveExtraEmotionIds } from "./presetCatalogActive";

export const ALLOWED_EMOTIONS = new Set([
  "joy",
  "fun",
  "funny",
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
  "curious",
  "beautiful",
  "celebrating",
  "laughing",
  "delicious",
]);

export function normalizeEmotion(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const v = raw.trim().toLowerCase();
  if (ALLOWED_EMOTIONS.has(v)) return v;
  if (peekActiveExtraEmotionIds().has(v)) return v;
  return null;
}
