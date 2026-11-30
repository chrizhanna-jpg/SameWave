/**
 * Match / Photo hold reveal safety — never leave opacity 0 forever when
 * expo-image skips onLoad (cache / MaskedView). Used by Photo blurIn and
 * holdUntilLoad paths.
 */

/** Force-reveal after this long if no onLoad / onLoadEnd arrived. */
export const PHOTO_HOLD_REVEAL_MS = 1500;

/**
 * True when a held (opacity-0) photo should force-reveal because no load
 * signal arrived within the timeout window.
 */
export function shouldForceRevealHold(input: {
  holding: boolean;
  revealed: boolean;
  elapsedMs: number;
  timeoutMs?: number;
}): boolean {
  if (!input.holding || input.revealed) return false;
  const limit = input.timeoutMs ?? PHOTO_HOLD_REVEAL_MS;
  return input.elapsedMs >= limit;
}
