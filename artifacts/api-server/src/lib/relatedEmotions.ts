/**
 * Related Feeling ids — keep in sync with artifacts/same-same/data/emotions.ts.
 * Used by /photos/candidates when relatedEmotionFactor is customized.
 */
const RELATED: Readonly<Record<string, readonly string[]>> = {
  joy: ["fun", "overjoyed", "hope", "pride", "wonder", "gratitude", "awe", "celebrating", "laughing", "delicious"],
  fun: ["joy", "funny", "overjoyed", "passion", "hope", "wonder", "weird", "celebrating", "laughing", "delicious"],
  funny: ["fun", "joy", "overjoyed", "weird", "celebrating", "laughing"],
  overjoyed: ["joy", "fun", "passion", "wonder", "hope", "awe", "celebrating", "laughing", "delicious"],
  celebrating: ["joy", "overjoyed", "fun", "laughing", "delicious", "pride", "gratitude", "hope"],
  laughing: ["joy", "fun", "funny", "overjoyed", "celebrating", "weird"],
  delicious: ["joy", "fun", "celebrating", "gratitude", "laughing"],
  love: ["caring", "romance", "joy", "hope", "gratitude"],
  caring: ["love", "romance", "calm", "hope", "gratitude"],
  romance: ["love", "caring", "hope", "calm"],
  passion: ["overjoyed", "love", "romance", "pride", "intense"],
  intense: ["passion", "overjoyed", "anger", "stressful", "pride"],
  hope: ["joy", "love", "pride", "caring", "gratitude", "awe"],
  gratitude: ["love", "caring", "hope", "calm", "joy"],
  pride: ["hope", "joy", "passion", "calm"],
  wonder: ["overjoyed", "joy", "fear", "scared", "awe", "weird"],
  awe: ["joy", "overjoyed", "hope", "calm", "wonder", "weird", "beautiful"],
  beautiful: ["awe", "love", "gratitude", "joy", "hope"],
  curious: ["awe", "wonder", "hope", "fun"],
  weird: ["wonder", "fun", "awe", "curious"],
  calm: ["caring", "romance", "hope", "gratitude", "lonely", "awe", "tired", "relaxing", "rest"],
  relaxing: ["calm", "tired", "gratitude", "caring", "romance", "hope", "rest"],
  rest: ["calm", "relaxing", "tired", "gratitude", "caring"],
  tired: ["calm", "stress", "sad", "lonely", "relaxing", "rest"],
  sad: ["lonely", "grief", "heartbroken", "longing", "tired"],
  lonely: ["sad", "grief", "heartbroken", "calm", "tired"],
  grief: ["sad", "lonely", "heartbroken", "longing"],
  heartbroken: ["sad", "grief", "lonely", "anger"],
  longing: ["sad", "lonely", "stress", "heartbroken"],
  scared: ["fear", "anger", "sad", "wonder"],
  anger: ["stress", "fear", "heartbroken", "longing"],
  stress: ["anger", "longing", "sad", "scared", "tired", "stressful"],
  stressful: ["stress", "anger", "scared", "tired", "intense"],
  fear: ["scared", "anger", "stress", "sad"],
};

/** Other feeling ids that count as a partial match for `emotion`. */
export function relatedEmotionIds(emotion: string | null | undefined): string[] {
  if (!emotion) return [];
  const key = emotion.trim().toLowerCase();
  if (!key) return [];
  const list = RELATED[key];
  return list ? [...list] : [];
}