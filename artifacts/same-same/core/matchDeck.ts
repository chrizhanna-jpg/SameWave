/**
 * Client-side Match deck: filter stock/demo seeds and rank live candidates
 * feeling-first. Uses /photos/candidates rows (incl. wavedAtYou).
 */
import { dailyTopicFor } from "./dailyTopic";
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
  // Stock pool is served as public https://images.unsplash.com/…; real uploads
  // use /api/photos/…/image (relative or same-origin).
  if (/^https?:\/\//i.test(candidate.uri.trim())) return true;
  return false;
}

export function isMatchableCandidate(candidate: Pick<Candidate, "id" | "uri">): boolean {
  return !isStockOrDemoCandidate(candidate);
}

/**
 * Feeling-first buckets. Topic-only (no feeling affinity) is still a strong
 * card. True "neither" (no shared feeling nor topic) sorts last when showAll.
 */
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

/**
 * Feeling-first ranking. Always returns a bucket; "neither" is tier -1
 * (kept when showAll, dropped when showAll=false).
 */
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

/** True when the candidate shares feeling (exact/related) or topic. */
export function isStrongMatchCard(
  mine: { emotion: string | null; topic: string | null },
  theirs: { emotion: string | null; topic: string | null },
  relatedEmotionFactor?: number,
): boolean {
  return matchRankBucket(mine, theirs, relatedEmotionFactor).tier >= 0;
}

function sameCountry(
  mine: string | null | undefined,
  theirs: string | null | undefined,
): boolean {
  const a = mine?.trim().toUpperCase() ?? "";
  const b = theirs?.trim().toUpperCase() ?? "";
  return a.length === 2 && a === b;
}

/** Capture/share time for recency — prefer takenAt, else createdAt. */
export function candidateRecencyMs(c: Pick<Candidate, "takenAt" | "createdAt">): number {
  return Date.parse(c.takenAt ?? "") || Date.parse(c.createdAt ?? "") || 0;
}

export type RankMatchOptions = {
  excludeIds?: readonly string[];
  ownPhotoIds?: readonly string[];
  /** Voter capture/home country — small same-country tie-break. */
  countryCode?: string | null;
  /** Override "today" Daily topic id (tests); default dailyTopicFor().id. */
  dailyTopicId?: string | null;
  /**
   * When true (default), keep cards that share neither feeling nor topic
   * (sorted last). When false, reproduce legacy strong-only filtering.
   */
  showAll?: boolean;
  /** Partial remote matching config (weights + showAll). */
  matching?: Partial<MatchingConfig> | null;
};

/**
 * Live cards ranked feeling-first. Inbound `wavedAtYou` first.
 * Within a tier: Daily topic → same country → server score → recency.
 * Stock/demo filtered out. "Neither" cards last when showAll.
 */
export function rankMatchCandidates(
  candidates: readonly Candidate[],
  mine: { emotion: string | null; topic: string | null },
  options: RankMatchOptions = {},
): Candidate[] {
  const excluded = new Set(options.excludeIds ?? []);
  const own = new Set(options.ownPhotoIds ?? []);
  const dailyId =
    options.dailyTopicId === undefined ? dailyTopicFor().id : options.dailyTopicId;
  const mineCountry = options.countryCode ?? null;
  const showAll =
    options.showAll ??
    options.matching?.showAll ??
    DEFAULT_MATCHING_CONFIG.showAll;
  const relatedFactor =
    options.matching?.weights?.relatedEmotionFactor ??
    DEFAULT_MATCHING_CONFIG.weights.relatedEmotionFactor;

  return candidates
    .filter((c) => {
      if (excluded.has(c.id) || own.has(c.id)) return false;
      if (!isMatchableCandidate(c)) return false;
      if (showAll) return true;
      return isStrongMatchCard(mine, { emotion: c.emotion, topic: c.theme }, relatedFactor);
    })
    .map((c) => {
      const rank = matchRankBucket(
        mine,
        { emotion: c.emotion, topic: c.theme },
        relatedFactor,
      );
      const daily = dailyId && c.theme && topicAffinity(dailyId, c.theme) === 1 ? 1 : 0;
      const country = sameCountry(mineCountry, c.countryCode) ? 1 : 0;
      const recency = candidateRecencyMs(c);
      return { c, rank, daily, country, recency };
    })
    .sort(
      (a, b) =>
        Number(Boolean(b.c.wavedAtYou)) - Number(Boolean(a.c.wavedAtYou)) ||
        b.rank.tier - a.rank.tier ||
        b.rank.emotion - a.rank.emotion ||
        b.daily - a.daily ||
        b.country - a.country ||
        b.c.score - a.c.score ||
        b.recency - a.recency,
    )
    .map((row) => row.c);
}
