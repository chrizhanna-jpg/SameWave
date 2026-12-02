/**
 * Public Match ranking config — env-tunable without an app update.
 * Defaults mirror artifacts/same-same/core/matchingConfig.ts.
 */

export type MatchingWeights = {
  emotion: number;
  topic: number;
  sameDayTopic: number;
  relatedEmotionFactor: number;
};

export type MatchingConfig = {
  showAll: boolean;
  weights: MatchingWeights;
};

export const DEFAULT_MATCHING_CONFIG: MatchingConfig = {
  showAll: true,
  weights: {
    emotion: 70,
    topic: 45,
    sameDayTopic: 220,
    relatedEmotionFactor: 0.45,
  },
};

function clampNumber(raw: unknown, fallback: number, min: number, max: number): number {
  const n =
    typeof raw === "number"
      ? raw
      : typeof raw === "string" && raw.trim() !== ""
        ? Number(raw)
        : NaN;
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function parseShowAll(raw: string | undefined, fallback: boolean): boolean {
  if (raw == null || raw.trim() === "") return fallback;
  const v = raw.trim().toLowerCase();
  if (v === "1" || v === "true" || v === "yes" || v === "on") return true;
  if (v === "0" || v === "false" || v === "no" || v === "off") return false;
  return fallback;
}

/**
 * Resolve matching config from environment.
 *
 * Env vars (all optional):
 *   MATCHING_SHOW_ALL                 default true
 *   MATCHING_WEIGHT_EMOTION           default 70
 *   MATCHING_WEIGHT_TOPIC             default 45
 *   MATCHING_WEIGHT_SAME_DAY_TOPIC    default 220
 *   MATCHING_RELATED_EMOTION_FACTOR   default 0.45 (clamped 0..1)
 */
export function resolveMatchingConfig(
  env: NodeJS.ProcessEnv = process.env,
): MatchingConfig {
  const defaults = DEFAULT_MATCHING_CONFIG;
  return {
    showAll: parseShowAll(env.MATCHING_SHOW_ALL, defaults.showAll),
    weights: {
      emotion: clampNumber(
        env.MATCHING_WEIGHT_EMOTION,
        defaults.weights.emotion,
        0,
        1000,
      ),
      topic: clampNumber(
        env.MATCHING_WEIGHT_TOPIC,
        defaults.weights.topic,
        0,
        1000,
      ),
      sameDayTopic: clampNumber(
        env.MATCHING_WEIGHT_SAME_DAY_TOPIC,
        defaults.weights.sameDayTopic,
        0,
        5000,
      ),
      relatedEmotionFactor: clampNumber(
        env.MATCHING_RELATED_EMOTION_FACTOR,
        defaults.weights.relatedEmotionFactor,
        0,
        1,
      ),
    },
  };
}
