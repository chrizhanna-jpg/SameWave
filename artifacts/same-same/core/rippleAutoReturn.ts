/**
 * Build 90 — after a Ripple that did not become a Wave, show
 * "Your Ripple is out there" for 2.5s, then return to the next Matching
 * candidate already in the deck. Home cancels that timer. An empty deck
 * goes Home instead of an empty Matching screen.
 *
 * The Wave celebration is a different result and never arms this timer.
 */

export const BUILD_90_RIPPLE_AUTO_RETURN_MARKER =
  "samewave-build-90-ripple-auto-return";

/** Chris, 22 Dec 2026: hold the confirmation, then continue Matching. */
export const RIPPLE_SENT_CONFIRM_MS = 2500;

export const RIPPLE_SENT_CONFIRM_TITLE = "Your Ripple is out there";

export const RIPPLE_SENT_HOME_LABEL = "Home";

export type RippleOfferResult = "waiting" | "wave" | "skipped";

/** Only a non-wave send shows the confirmation. Wave keeps its ceremony. */
export function shouldConfirmRippleSent(result: RippleOfferResult): boolean {
  return result !== "wave";
}

export type RippleConfirmPlan =
  | { kind: "wave" }
  | {
      kind: "confirm";
      delayMs: number;
      title: string;
      homeLabel: string;
    };

export function planAfterRippleOffer(result: RippleOfferResult): RippleConfirmPlan {
  if (!shouldConfirmRippleSent(result)) return { kind: "wave" };
  return {
    kind: "confirm",
    delayMs: RIPPLE_SENT_CONFIRM_MS,
    title: RIPPLE_SENT_CONFIRM_TITLE,
    homeLabel: RIPPLE_SENT_HOME_LABEL,
  };
}

export type AfterRippleConfirm =
  | { destination: "matching"; nextIndex: number }
  | { destination: "home" };

/**
 * `index` is the card just offered. A later card in the same deck continues
 * Matching without a reload. No later card means Home.
 */
export function destinationAfterRippleConfirm(input: {
  deckLength: number;
  index: number;
}): AfterRippleConfirm {
  const nextIndex = input.index + 1;
  if (input.deckLength > 0 && nextIndex >= 0 && nextIndex < input.deckLength) {
    return { destination: "matching", nextIndex };
  }
  return { destination: "home" };
}

export type RippleConfirmNavigation =
  | { navigate: "none" }
  | { navigate: "home" }
  | { navigate: "matching"; nextIndex: number };

/** Timer fire. A cancelled confirm does not navigate. */
export function applyRippleConfirmTimeout(input: {
  cancelled: boolean;
  deckLength: number;
  index: number;
}): RippleConfirmNavigation {
  if (input.cancelled) return { navigate: "none" };
  const dest = destinationAfterRippleConfirm(input);
  if (dest.destination === "home") return { navigate: "home" };
  return { navigate: "matching", nextIndex: dest.nextIndex };
}

export type Clock = {
  setTimeout: (fn: () => void, ms: number) => unknown;
  clearTimeout: (id: unknown) => void;
};

export type RippleConfirmController = {
  arm: (onFire: () => void) => void;
  /**
   * Home / Done. Returns false when the timer already fired, so a late tap
   * cannot navigate a second time.
   */
  dismiss: (onDismiss: () => void) => boolean;
  /** Unmount or another navigation. Drops a pending fire. */
  cancel: () => void;
  pending: () => boolean;
};

export function createRippleConfirmController(
  clock: Clock,
  delayMs: number = RIPPLE_SENT_CONFIRM_MS,
): RippleConfirmController {
  let generation = 0;
  let handle: unknown = null;
  let settled = false;

  const clearHandle = () => {
    if (handle !== null) {
      clock.clearTimeout(handle);
      handle = null;
    }
  };

  const cancelTimer = () => {
    generation += 1;
    clearHandle();
  };

  return {
    arm(onFire) {
      cancelTimer();
      settled = false;
      const gen = generation;
      handle = clock.setTimeout(() => {
        if (gen !== generation || settled) return;
        handle = null;
        settled = true;
        onFire();
      }, delayMs);
    },
    dismiss(onDismiss) {
      if (settled) return false;
      settled = true;
      cancelTimer();
      onDismiss();
      return true;
    },
    cancel() {
      settled = true;
      cancelTimer();
    },
    pending: () => handle !== null && !settled,
  };
}
