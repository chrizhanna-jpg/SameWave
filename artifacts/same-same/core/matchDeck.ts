/**
 * Client-side Match deck: filter stock/demo seeds. Server SQL owns order.
 * Uses /photos/candidates rows (incl. wavedAtYou).
 */
import { emotionAffinity } from "../data/emotions";
import { topicAffinity } from "../data/topics";
import {
  DEFAULT_MATCHING_CONFIG,
  type MatchingConfig,
} from "./matchingConfig";
import type { Candidate } from "./types";

const STOCK_ID = /^(stock_|atlas_global_seed_)/i;

/**
 * Curated Unsplash / seed rows. Server still returns them from the stock pool
 * (CDN https URIs and/or stock_% / atlas_global_seed_% ids). Filter here only.
 */
export function isStockOrDemoCandidate(candidate: Pick<Candidate, "id" | "uri">): boolean {
  const id = candidate.id.trim();
  if (STOCK_ID.test(id)) return true;
  if (/^https?:\/\//i.test(candidate.uri.trim())) return true;
  return false;
}

export function isMatchableCandidate(candidate: Pick<Candidate, "id" | "uri">): boolean {
  return !isStockOrDemoCandidate(candidate);
}

export type MatchRankBucket =
  | "same-feeling+topic"
  | "same-feeling"
  | "related-feeling+topic"
  | "related-feeling"
  | "topic-only"
  | "neither";

export type MatchRank = {
  bucket: MatchRankBucket;
  tier: number;
  emotion: number;
  topic: number;
};

export function matchRankBucket(
  mine: { emotion: string | null; topic: string | null },
  theirs: { emotion: string | null; topic: string | null },
  relatedEmotionFactor: number = DEFAULT_MATCHING_CONFIG.weights.relatedEmotionFactor,
): MatchRank {
  const emotion = emotionAffinity(mine.emotion, theirs.emotion, relatedEmotionFactor);
  const topic = topicAffinity(mine.topic, theirs.topic);
  if (emotion === 1 && topic === 1) {
    return { bucket: "same-feeling+topic", tier: 4, emotion, topic };
  }
  if (emotion === 1) {
    return { bucket: "same-feeling", tier: 3, emotion, topic };
  }
  if (emotion > 0 && topic === 1) {
    return { bucket: "related-feeling+topic", tier: 2, emotion, topic };
  }
  if (emotion > 0) {
    return { bucket: "related-feeling", tier: 1, emotion, topic };
  }
  if (topic === 1) {
    return { bucket: "topic-only", tier: 0, emotion, topic };
  }
  return { bucket: "neither", tier: -1, emotion, topic };
}

export function isStrongMatchCard(
  mine: { emotion: string | null; topic: string | null },
  theirs: { emotion: string | null; topic: string | null },
  relatedEmotionFactor?: number,
): boolean {
  return matchRankBucket(mine, theirs, relatedEmotionFactor).tier >= 0;
}

/** Capture/share time for recency — prefer takenAt, else createdAt. */
export function candidateRecencyMs(c: Pick<Candidate, "takenAt" | "createdAt">): number {
  return Date.parse(c.takenAt ?? "") || Date.parse(c.createdAt ?? "") || 0;
}

export type RankMatchOptions = {
  excludeIds?: readonly string[];
  ownPhotoIds?: readonly string[];
  countryCode?: string | null;
  dailyTopicId?: string | null;
  showAll?: boolean;
  matching?: Partial<MatchingConfig> | null;
};

/**
 * Filter Match candidates — preserve server order from GET /photos/candidates.
 * Stock/demo and optional weak cards drop out; no client re-rank.
 */
export function rankMatchCandidates(
  candidates: readonly Candidate[],
  mine: { emotion: string | null; topic: string | null },
  options: RankMatchOptions = {},
): Candidate[] {
  const excluded = new Set(options.excludeIds ?? []);
  const own = new Set(options.ownPhotoIds ?? []);
  const showAll =
    options.showAll ??
    options.matching?.showAll ??
    DEFAULT_MATCHING_CONFIG.showAll;
  const relatedFactor =
    options.matching?.weights?.relatedEmotionFactor ??
    DEFAULT_MATCHING_CONFIG.weights.relatedEmotionFactor;

  return candidates.filter((c) => {
    if (excluded.has(c.id) || own.has(c.id)) return false;
    if (!isMatchableCandidate(c)) return false;
    if (showAll) return true;
    return isStrongMatchCard(mine, { emotion: c.emotion, topic: c.theme }, relatedFactor);
  });
}