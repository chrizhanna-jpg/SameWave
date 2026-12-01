import { PHOTO_BLUR_IN_RADIUS } from "@/core/photoBlurIn";

/**
 * Match Pass (X): keep the current bottom photo on screen — never a black gap.
 *
 * Sequence (Chris, Nov 2026):
 * 1. Blur the current matching photo immediately.
 * 2. Hold that blur while the next suggestion loads.
 * 3. Morph current-blur → next-blur, then sharpen the next photo quickly.
 * 4. Only if the wait is long, show quiet “Finding another moment…” copy.
 */

/** Soft radius while holding / morphing (same as photo blur-in). */
export const MATCH_PASS_BLUR_RADIUS = PHOTO_BLUR_IN_RADIUS;

/** Crossfade between blurred current and blurred next. */
export const MATCH_PASS_MORPH_MS = 280;

/** Soft hold on the next photo after morph before snapping sharp. */
export const MATCH_PASS_SHARPEN_MS = 320;

/**
 * Show “Finding another moment…” only after the hold has lasted this long.
 * Short waits stay silent.
 */
export const MATCH_PASS_FINDING_AFTER_MS = 650;

export const MATCH_PASS_FINDING_COPY = "Finding another moment…";

export function shouldShowPassFindingCopy(heldForMs: number): boolean {
  return heldForMs >= MATCH_PASS_FINDING_AFTER_MS;
}
