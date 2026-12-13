import { PHOTO_BLUR_IN_RADIUS } from "@/core/photoBlurIn";
import { PHOTO_PREVIEW_CROSSFADE_MS } from "@/core/photoBlurPreview";

/**
 * Match Pass (X): keep the current bottom photo on screen — never a black gap.
 * Timings match Play closed-test build 62 (versionCode 62 @ c585c75): fast morph
 * and sharpen overlapping the download. Deck-preview paints immediately on top of
 * that (no extra 1.5s wait — see 78d5e3b regression).
 */

/** Soft radius while holding / morphing (same as photo blur-in). */
export const MATCH_PASS_BLUR_RADIUS = PHOTO_BLUR_IN_RADIUS;

/** Crossfade blurred outgoing off the incoming layer (build 62). */
export const MATCH_PASS_MORPH_MS = 280;

/** Soft hold on incoming before snap-sharp — overlaps HD download (build 62). */
export const MATCH_PASS_SHARPEN_MS = 320;

/** Preview → HD crossfade on Match bottom candidates. */
export const MATCH_PREVIEW_CROSSFADE_MS = PHOTO_PREVIEW_CROSSFADE_MS;