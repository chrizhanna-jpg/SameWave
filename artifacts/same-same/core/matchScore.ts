/**
 * How closely two Ripples match on emotion and Topic.
 *
 * The server still ranks by photo labels; this layer re-scores candidates
 * with the person's chosen emotion and Topic so suggestions favour the same
 * feeling and the same Topic, without changing the API.
 *
 * Default weights (out of 100 soft blend + same-day boost):
 *   same emotion + same Topic  → 100
 *   same emotion only          →  70
 *   same Topic only            →  45
 *   related emotion only       →  ~32 (relatedEmotionFactor × 70)
 *   related emotion + Topic    →  ~77
 *   neither                    →   0
 *
 * Weights (and relatedEmotionFactor) can be overridden from
 * GET /api/config/matching without an app update.
 *
 * Time/place match bonuses stay separate (see core/bonuses.ts).
 */
import { isSameUtcDay } from "./dailyTopic";
import { emotionAffinity } from "../data/emotions";
import {
  DEFAULT_MATCHING_WEIGHTS,
  type MatchingWeights,
} from "./matchingConfig";
import { topicAffinity } from "../data/topics";

/** @deprecated Prefer DEFAULT_MATCHING_WEIGHTS — kept for existing imports. */
export const MATCH_WEIGHTS = {
  emotion: DEFAULT_MATCHING_WEIGHTS.emotion,
  topic: DEFAULT_MATCHING_WEIGHTS.topic,
  sameDayTopic: DEFAULT_MATCHING_WEIGHTS.sameDayTopic,
} as const;

export interface MatchAxes {
  emotion: string | null;
  topic: string | null;
  /** ISO time the Ripple was sent, or the candidate was created. */
  at?: string | null;
}

function weightsOrDefault(weights?: Partial<MatchingWeights> | null): MatchingWeights {
  if (!weights) return DEFAULT_MATCHING_WEIGHTS;
  return {
    emotion: weights.emotion ?? DEFAULT_MATCHING_WEIGHTS.emotion,
    topic: weights.topic ?? DEFAULT_MATCHING_WEIGHTS.topic,
    sameDayTopic: weights.sameDayTopic ?? DEFAULT_MATCHING_WEIGHTS.sameDayTopic,
    relatedEmotionFactor:
      weights.relatedEmotionFactor ?? DEFAULT_MATCHING_WEIGHTS.relatedEmotionFactor,
  };
}

/** 0..softMax blend of emotion and Topic affinity. */
export function emotionTopicScore(
  mine: MatchAxes,
  theirs: MatchAxes,
  weights?: Partial<MatchingWeights> | null,
): number {
  const w = weightsOrDefault(weights);
  const emotion = emotionAffinity(mine.emotion, theirs.emotion, w.relatedEmotionFactor);
  const topic = topicAffinity(mine.topic, theirs.topic, w.relatedEmotionFactor);
  return Math.round(emotion * w.emotion + topic * w.topic);
}

/** True when both share a Topic and fall on the same UTC calendar day. */
export function sameDayTopicMatch(mine: MatchAxes, theirs: MatchAxes): boolean {
  return topicAffinity(mine.topic, theirs.topic) === 1 && isSameUtcDay(mine.at ?? null, theirs.at ?? null);
}

/**
 * Combine the server's photo score with the emotion/Topic blend.
 * Photo similarity stays in the mix so visual closeness still matters;
 * emotion/Topic can lift or lower a candidate within the same page.
 */
export function combinedMatchScore(
  serverScore: number,
  mine: MatchAxes,
  theirs: MatchAxes,
  weights?: Partial<MatchingWeights> | null,
): number {
  const w = weightsOrDefault(weights);
  const soft = emotionTopicScore(mine, theirs, w);
  const daily = sameDayTopicMatch(mine, theirs) ? w.sameDayTopic : 0;
  // Server scores typically sit around 0..40; soft is 0..100 with defaults.
  return serverScore * 1.2 + soft + daily;
}
