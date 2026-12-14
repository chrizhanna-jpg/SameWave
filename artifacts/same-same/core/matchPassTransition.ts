import { PHOTO_BLUR_IN_RADIUS } from "@/core/photoBlurIn";

/**
 * Match bottom candidates: blur paints instantly (deck-preview / inline), then
 * sharpen at max(HD download, MATCH_CANDIDATE_RESOLVE_MS). The timer starts when
 * the blurred preview is on screen — never added on top of a slow download.
 */

/**
 * Parallel blur-to-clear window (ms). Time to sharp = max(HD load, this value).
 */
export const MATCH_CANDIDATE_RESOLVE_MS = 1000;

function matchPhaseMs(fraction: number, minMs = 200): number {
  return Math.max(minMs, Math.round(MATCH_CANDIDATE_RESOLVE_MS * fraction));
}

/** Soft radius while holding / morphing (same as photo blur-in). */
export const MATCH_PASS_BLUR_RADIUS = PHOTO_BLUR_IN_RADIUS;

/** Crossfade blurred outgoing off the incoming layer. */
export const MATCH_PASS_MORPH_MS = matchPhaseMs(0.28, 280);

/**
 * After incoming bottom preview is soft-ready, reveal Pass/Ripple at half the
 * outgoing morph duration (was: hidden until morph finished — full MATCH_PASS_MORPH_MS).
 */
export const MATCH_ACTIONS_REVEAL_AFTER_SOFT_MS = Math.max(
  100,
  Math.round(MATCH_PASS_MORPH_MS / 2),
);

/** Overlapping soft blur before snap-sharp (equals MATCH_CANDIDATE_RESOLVE_MS). */
export const MATCH_PASS_SHARPEN_MS = MATCH_CANDIDATE_RESOLVE_MS;

/** Preview → HD crossfade on Match bottom candidates. */
export const MATCH_PREVIEW_CROSSFADE_MS = matchPhaseMs(0.22);