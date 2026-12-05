/**
 * Shared blur→sharp loading for photographs.
 * Same starting radius the Wave reveal ceremony uses (`blurRadius={16}`).
 */

/** Soft start while the photo is settling in. */
export const PHOTO_BLUR_IN_RADIUS = 16;

/**
 * Soft→sharp settle after the image reports loaded (~200ms fade), not a
 * fixed multi-second hold. Wave reveal ceremony still uses its own
 * `motion.waveSharpen` timing on WaveJoin's static blurRadius.
 */
export const PHOTO_BLUR_IN_MS = 200;

/** Discrete blur radius: soft until `elapsedMs` reaches the hold, then sharp. */
export function blurInRadiusAt(elapsedMs: number, holdMs = PHOTO_BLUR_IN_MS): number {
  if (elapsedMs < 0) return PHOTO_BLUR_IN_RADIUS;
  return elapsedMs >= holdMs ? 0 : PHOTO_BLUR_IN_RADIUS;
}
