/**
 * Build 89 — Skip must not flash black or ghost the previous photo.
 * Outgoing layer stays mounted. Morph end leaves its opacity at 0.
 * beginPassHold is what raises opacity to 1 for the next Skip.
 */

export const BUILD_89_NO_SKIP_FLASH_MARKER = "samewave-build-89-no-skip-flash";

export const BOTTOM_OUTGOING_LAYER_KEY = "bottom-outgoing";
export const BOTTOM_CURRENT_LAYER_KEY = "bottom-current";

/** Opacity after finishPassMorph. Never 1 — that ghosted the skipped photo. */
export function passOutgoingOpacityOnFinish(): 0 {
  return 0;
}

export type BottomLayerMount = {
  outgoingKey: typeof BOTTOM_OUTGOING_LAYER_KEY;
  currentKey: typeof BOTTOM_CURRENT_LAYER_KEY;
  outgoingMounted: true;
  currentMounted: true;
};

/** Both layers stay mounted when Skip toggles the outgoing photo. */
export function bottomLayersWhenOutgoingToggles(_hasOutgoing: boolean): BottomLayerMount {
  return {
    outgoingKey: BOTTOM_OUTGOING_LAYER_KEY,
    currentKey: BOTTOM_CURRENT_LAYER_KEY,
    outgoingMounted: true,
    currentMounted: true,
  };
}

export function currentBottomRemounts(beforeOutgoing: boolean, afterOutgoing: boolean): boolean {
  const before = bottomLayersWhenOutgoingToggles(beforeOutgoing);
  const after = bottomLayersWhenOutgoingToggles(afterOutgoing);
  return before.currentKey !== after.currentKey || before.currentMounted !== after.currentMounted;
}
