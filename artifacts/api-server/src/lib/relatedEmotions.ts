/**
 * Related Feeling ids — keep in sync with artifacts/same-same/data/emotions.ts.
 * Used by /photos/candidates when relatedEmotionFactor is customized.
 */
const RELATED: Readonly<Record<string, readonly string[]>> = {
  joy: ["fun", "funny", "overjoyed", "hope", "pride", "wonder", "gratitude", "awe"],
  fun: ["joy", "funny", "overjoyed", "passion", "hope", "wonder"],
  funny: ["fun", "joy", "overjoyed", "weird", "celebrating"],
  overjoyed: ["joy", "fun", "passion", "wonder", "hope", "awe"],
  love: ["caring", "romance", "passion", "gratitude"],
  caring: ["love", "romance", "gratitude", "hope"],
  romance: ["love", "caring", "passion"],
  passion: ["love", "romance", "intense", "overjoyed", "fun"],
  intense: ["passion", "anger", "stress", "stressful"],
  hope: ["joy", "gratitude", "pride", "calm"],
  gratitude: ["joy", "love", "caring", "hope", "pride"],
  pride: ["joy", "hope", "gratitude"],
  wonder: ["joy", "fun", "awe", "overjoyed"],
  awe: ["wonder", "joy", "overjoyed", "calm"],
  calm: ["relaxing", "rest", "hope", "awe"],
  relaxing: ["calm", "rest", "tired"],
  rest: ["calm", "relaxing", "tired"],
  tired: ["rest", "relaxing", "sad", "lonely"],
  sad: ["lonely", "grief", "heartbroken", "tired"],
  lonely: ["sad", "longing", "grief", "heartbroken"],
  grief: ["sad", "lonely", "heartbroken", "longing"],
  heartbroken: ["sad", "lonely", "grief", "longing"],
  longing: ["lonely", "heartbroken", "grief", "sad"],
  scared: ["fear", "stress", "stressful"],
  anger: ["stress", "stressful", "intense", "fear"],
  stress: ["stressful", "anger", "scared", "intense"],
  stressful: ["stress", "anger", "scared", "intense"],
  fear: ["scared", "anger", "stress"],
};

/** Other feeling ids that count as a partial match for `emotion`. */
export function relatedEmotionIds(emotion: string | null | undefined): string[] {
  if (!emotion) return [];
  const key = emotion.trim().toLowerCase();
  if (!key) return [];
  const list = RELATED[key];
  return list ? [...list] : [];
}
