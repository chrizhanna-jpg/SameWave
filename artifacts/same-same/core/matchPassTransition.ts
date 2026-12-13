import { PHOTO_BLUR_IN_RADIUS } from "@/core/photoBlurIn";

/**
 * Match Pass (X) / Offer a Ripple: keep the current bottom photo on screen —
 * never a black gap. After X or ripple, the outgoing photo blurs out and the
 * next candidate resolves blur → clear inside one calm window.
 *
 * **Tune here:** `MATCH_CANDIDATE_RESOLVE_MS` (~1–2s; default 1.5s).
 * Benchmark note: Material motion uses ~200–300ms for standard transitions;
 * calmer photo apps often sit ~300–400ms per phase. We stretch the full
 * blur-to-clear arc to this single duration so HD can finish loading behind
 * the blurred preview instead of flashing black.
 */

/**
 * Total calm window from Pass / ripple tap until the next bottom photo is sharp.
 * Incoming blur-in, preview→HD crossfade, and outgoing morph are derived below.
 */
export const MATCH_CANDIDATE_RESOLVE_MS = 1500;

function matchPhaseMs(fraction: number, minMs = 200): number {
  return Math.max(minMs, Math.round(MATCH_CANDIDATE_RESOLVE_MS * fraction));
}

/** Soft radius while holding / morphing (same as photo blur-in). */
export const MATCH_PASS_BLUR_RADIUS = PHOTO_BLUR_IN_RADIUS;

/** Crossfade blurred outgoing off the incoming layer. */
export const MATCH_PASS_MORPH_MS = matchPhaseMs(0.2);

/** Soft blur hold on the incoming photo before snap-sharp (equals the full window). */
export const MATCH_PASS_SHARPEN_MS = MATCH_CANDIDATE_RESOLVE_MS;

/** Preview → HD crossfade on Match bottom candidates. */
export const MATCH_PREVIEW_CROSSFADE_MS = matchPhaseMs(0.22);

/**
 * Show “Finding another moment…” only after the hold has lasted this long.
 * Short waits stay silent.
 */
export const MATCH_PASS_FINDING_AFTER_MS = matchPhaseMs(0.45, 650);

export const MATCH_PASS_FINDING_COPY = "Finding another moment…";

export function shouldShowPassFindingCopy(heldForMs: number): boolean {
  return heldForMs >= MATCH_PASS_FINDING_AFTER_MS;
}