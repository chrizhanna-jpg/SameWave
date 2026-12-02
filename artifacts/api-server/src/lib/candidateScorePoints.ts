/**
 * Map dashboard Match weights onto /photos/candidates SQL point values.
 *
 * At DEFAULT weights, emotion/theme points match today's hard-coded scores
 * (emotion exact 8, theme 10/7/6) and related/same-day stay 0 so ordering is
 * unchanged until Chris saves different slider values.
 */
import {
  DEFAULT_MATCHING_CONFIG,
  type MatchingWeights,
} from "./matchingConfig";

/** Legacy hard-coded points in candidates SQL before weight wiring. */
export const LEGACY_CANDIDATE_POINTS = {
  emotionExact: 8,
  themeExact: 10,
  themeAdjacent: 6,
  themeContains: 7,
} as const;

export type CandidateScorePoints = {
  emotionExact: number;
  /** 0 at default relatedEmotionFactor — related feelings unused today. */
  emotionRelated: number;
  themeExact: number;
  themeAdjacent: number;
  themeContains: number;
  /** 0 at default sameDayTopic — same-day boost unused on server today. */
  sameDayTopic: number;
};

function nearlyEqual(a: number, b: number): boolean {
  return Math.abs(a - b) < 1e-9;
}

export function isDefaultMatchingWeights(weights: MatchingWeights): boolean {
  const d = DEFAULT_MATCHING_CONFIG.weights;
  return (
    nearlyEqual(weights.emotion, d.emotion) &&
    nearlyEqual(weights.topic, d.topic) &&
    nearlyEqual(weights.sameDayTopic, d.sameDayTopic) &&
    nearlyEqual(weights.relatedEmotionFactor, d.relatedEmotionFactor)
  );
}

/**
 * Convert resolved matching weights into absolute SQL point values.
 * Default weights → LEGACY_CANDIDATE_POINTS (+ related/sameDay = 0).
 */
export function candidateScorePoints(
  weights: MatchingWeights,
): CandidateScorePoints {
  const d = DEFAULT_MATCHING_CONFIG.weights;
  const emotionScale =
    d.emotion > 0 ? Math.max(0, weights.emotion) / d.emotion : 1;
  const topicScale = d.topic > 0 ? Math.max(0, weights.topic) / d.topic : 1;

  const emotionExact = emotionScale * LEGACY_CANDIDATE_POINTS.emotionExact;
  const themeExact = topicScale * LEGACY_CANDIDATE_POINTS.themeExact;
  const themeAdjacent = topicScale * LEGACY_CANDIDATE_POINTS.themeAdjacent;
  const themeContains = topicScale * LEGACY_CANDIDATE_POINTS.themeContains;

  // Related / same-day were not in server SQL. Keep them at 0 while those
  // sliders sit at defaults so default ordering matches today. Once Chris
  // changes the slider, enable the bonus scaled from the legacy theme/emotion
  // magnitudes so it stays in the same ballpark as other score terms.
  const emotionRelated = nearlyEqual(
    weights.relatedEmotionFactor,
    d.relatedEmotionFactor,
  )
    ? 0
    : emotionScale *
      LEGACY_CANDIDATE_POINTS.emotionExact *
      Math.min(1, Math.max(0, weights.relatedEmotionFactor));

  const sameDayTopic = nearlyEqual(weights.sameDayTopic, d.sameDayTopic)
    ? 0
    : (d.sameDayTopic > 0
        ? Math.max(0, weights.sameDayTopic) / d.sameDayTopic
        : 0) * LEGACY_CANDIDATE_POINTS.themeExact;

  return {
    emotionExact,
    emotionRelated,
    themeExact,
    themeAdjacent,
    themeContains,
    sameDayTopic,
  };
}

/** True when points match legacy hardcodes (default-parity check). */
export function isLegacyCandidateParity(points: CandidateScorePoints): boolean {
  return (
    nearlyEqual(points.emotionExact, LEGACY_CANDIDATE_POINTS.emotionExact) &&
    nearlyEqual(points.emotionRelated, 0) &&
    nearlyEqual(points.themeExact, LEGACY_CANDIDATE_POINTS.themeExact) &&
    nearlyEqual(points.themeAdjacent, LEGACY_CANDIDATE_POINTS.themeAdjacent) &&
    nearlyEqual(points.themeContains, LEGACY_CANDIDATE_POINTS.themeContains) &&
    nearlyEqual(points.sameDayTopic, 0)
  );
}
