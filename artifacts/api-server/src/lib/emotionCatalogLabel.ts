/**
 * Feeling id → label for moderator dashboard copy. Synced with emotions.ts via test.
 */
import { peekActiveExtraEmotionIds } from "./presetCatalogActive";

const EMOTION_LABELS: Record<string, string> = {
  joy: "Happy",
  fun: "Fun",
  funny: "Funny",
  overjoyed: "Overjoyed",
  celebrating: "Celebrating",
  laughing: "Laughing",
  delicious: "Delicious",
  love: "Love",
  caring: "Caring",
  romance: "Connected",
  passion: "Passionate",
  intense: "Intense",
  hope: "Hopeful",
  gratitude: "Grateful",
  pride: "Strength",
  wonder: "Surprised",
  awe: "Wonder",
  weird: "Weird",
  calm: "Calm",
  relaxing: "Relaxing",
  rest: "Rest",
  tired: "Tired",
  sad: "Sad",
  lonely: "Lonely",
  grief: "Loss",
  heartbroken: "Hurt",
  longing: "Shame",
  scared: "Scared",
  anger: "Anger",
  stress: "Frustrated",
  stressful: "Stressful",
  fear: "Disgust",
  curious: "Curious",
  beautiful: "Beautiful",
};

export function emotionCatalogLabel(id: string | null | undefined): string | null {
  if (!id) return null;
  const key = id.trim().toLowerCase();
  if (!key) return null;
  return EMOTION_LABELS[key] ?? (peekActiveExtraEmotionIds().has(key) ? key : null);
}