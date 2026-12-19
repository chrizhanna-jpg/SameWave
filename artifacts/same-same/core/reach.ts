/**
 * Match deck paging and Ripple "still waiting for a Wave" UI state.
 *
 * Only a deliberate tap in Match sends a same-vote. The
 * server forms a Wave when both people have said same about each other's photo.
 */
import type { Ripple, Wave } from "./types";

const HOUR = 60 * 60 * 1000;

export const MATCH = {
  /** Photos requested per page, and how many pages to read per Match session. */
  pageSize: 50,
  maxPages: 4,
  /** Latest Ripple is "travelling" until this long after send or until a Wave lands. */
  travelWindowMs: 7 * 24 * HOUR,
} as const;

export type MatchRules = typeof MATCH;

export function wavesForPhoto(waves: readonly Wave[], photoId: string): number {
  return waves.filter((w) => w.mine.photoId === photoId).length;
}

/** The Ripple still waiting for its Wave, if there is one. */
export function travellingRipple(
  ripples: readonly Ripple[],
  waves: readonly Wave[],
  now: number,
  rules: MatchRules = MATCH,
): Ripple | null {
  const latest = ripples[0];
  if (!latest) return null;
  if (wavesForPhoto(waves, latest.photoId) > 0) return null;
  const sentAt = Date.parse(latest.sentAt);
  if (Number.isFinite(sentAt) && now - sentAt > rules.travelWindowMs) return null;
  return latest;
}

/** Record photos seen on Match (offeredIds + pass count for legacy storage). */
export function withReachPass(ripple: Ripple, offeredIds: readonly string[], now: number): Ripple {
  return {
    ...ripple,
    reach: {
      passes: ripple.reach.passes + 1,
      lastPassAt: new Date(now).toISOString(),
      offeredIds: [...new Set([...ripple.reach.offeredIds, ...offeredIds])],
    },
  };
}