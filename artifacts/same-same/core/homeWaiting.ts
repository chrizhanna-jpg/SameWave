/**
 * Post-send confirmation copy and gates.
 *
 * Chris (29 Nov): the two-button splash ("Your Ripple is out there" +
 * Upload a new moment / Send more ripples) is the Ripple-tab waiting chrome.
 * Upload opens Match first. Home never shows the old one-button waiting card.
 *
 * Chris (22 Dec 2026, Build 90): Offer a Ripple that does not become a Wave
 * shows this confirmation on Match for 2.5s, then the next candidate.
 * Home on that screen cancels the timer. The Ripple tab still mounts the
 * two-button splash when postSendWaiting is armed (ui shots / legacy).
 *
 * Waiting is only for the offer that just happened (`postSendWaiting`),
 * until the user dismisses it. A travelling Ripple alone must not keep
 * that chrome on re-entry.
 */

/** Home never hosts post-send waiting — always normal brand + capture CTAs. */
export function shouldShowHomeWaiting(_opts: {
  hasTravellingRipple: boolean;
  postSendWaiting: boolean;
  sendingAnother: boolean;
  rippleOffered?: boolean;
}): boolean {
  return false;
}

/**
 * Ripple tab (and any shared splash host): rings + two-button confirmation
 * after Offer a Ripple on Match. `rippleOffered` is accepted for callers
 * but the gate is travelling + postSendWaiting (armed in markPostSendRippleOffered).
 */
export function shouldShowRippleSentWaiting(opts: {
  hasTravellingRipple: boolean;
  postSendWaiting: boolean;
  rippleOffered?: boolean;
}): boolean {
  return opts.hasTravellingRipple && opts.postSendWaiting;
}

export type HomeWaitingCopy = {
  title: string;
  tagline: string;
  caption: string | null;
};

/** Always the two-button splash copy (legacy one-button arrival copy removed). */
export function homeWaitingCopy(_opts?: { rippleOffered?: boolean }): HomeWaitingCopy {
  return {
    title: "Your Ripple is out there",
    tagline: "We'll tell you when someone shares your moment.",
    caption: "Waves usually arrive within a few days.",
  };
}
