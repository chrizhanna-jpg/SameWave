/**
 * Match ranking config shape shared by client ranking and GET /api/config/matching.
 * Fetch/cache lives in matchingConfigClient.ts (React Native).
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

/** Defaults match today's client constants; showAll true is the new product default. */
export const DEFAULT_MATCHING_WEIGHTS: MatchingWeights = {
  emotion: 70,
  topic: 45,
  sameDayTopic: 220,
  relatedEmotionFactor: 0.45,
};

export const DEFAULT_MATCHING_CONFIG: MatchingConfig = {
  showAll: true,
  weights: { ...DEFAULT_MATCHING_WEIGHTS },
};

function clampNumber(raw: unknown, fallback: number, min: number, max: number): number {
  const n = typeof raw === "number" ? raw : typeof raw === "string" ? Number(raw) : NaN;
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function clampBool(raw: unknown, fallback: boolean): boolean {
  if (typeof raw === "boolean") return raw;
  if (typeof raw === "string") {
    const v = raw.trim().toLowerCase();
    if (v === "1" || v === "true" || v === "yes" || v === "on") return true;
    if (v === "0" || v === "false" || v === "no" || v === "off") return false;
  }
  if (typeof raw === "number" && Number.isFinite(raw)) return raw !== 0;
  return fallback;
}

/** Parse a server/cache payload; missing or invalid fields fall back per-field. */
export function parseMatchingConfig(raw: unknown): MatchingConfig {
  if (!raw || typeof raw !== "object") {
    return { ...DEFAULT_MATCHING_CONFIG, weights: { ...DEFAULT_MATCHING_WEIGHTS } };
  }
  const body = raw as { showAll?: unknown; weights?: unknown };
  const w =
    body.weights && typeof body.weights === "object"
      ? (body.weights as Record<string, unknown>)
      : {};
  return {
    showAll: clampBool(body.showAll, DEFAULT_MATCHING_CONFIG.showAll),
    weights: {
      emotion: clampNumber(w.emotion, DEFAULT_MATCHING_WEIGHTS.emotion, 0, 1000),
      topic: clampNumber(w.topic, DEFAULT_MATCHING_WEIGHTS.topic, 0, 1000),
      sameDayTopic: clampNumber(
        w.sameDayTopic,
        DEFAULT_MATCHING_WEIGHTS.sameDayTopic,
        0,
        5000,
      ),
      relatedEmotionFactor: clampNumber(
        w.relatedEmotionFactor,
        DEFAULT_MATCHING_WEIGHTS.relatedEmotionFactor,
        0,
        1,
      ),
    },
  };
}
