/**
 * Animation end-state helpers.
 *
 * Android "Remove animations" / reduce-motion can stop CompositeAnimation with
 * `finished: false`, so UI that only advances in `.start(({ finished }) => …)`
 * never reaches its resting state (Wave blur, Match Pass morph, chrome hide).
 * Always settle the end state whether the run completed or was interrupted.
 */

import type { Animated } from "react-native";

/** Call `onSettle` once — whether the animation finishes or is stopped. */
export function startAnimatedWithSettle(
  animation: Animated.CompositeAnimation,
  onSettle: () => void,
): { stop: () => void } {
  let settled = false;
  const settle = () => {
    if (settled) return;
    settled = true;
    onSettle();
  };
  animation.start(() => {
    settle();
  });
  return {
    stop: () => {
      animation.stop();
      settle();
    },
  };
}

/**
 * Pure decision: after motion preference is known, a Wave that is still in a
 * blurred ceremony phase under reduce-motion must jump to done (clear blur).
 */
export function shouldForceWaveCeremonyDone(input: {
  motionReady: boolean;
  reduced: boolean;
  phase: string;
}): boolean {
  if (!input.motionReady || !input.reduced) return false;
  return input.phase === "pulse" || input.phase === "build" || input.phase === "splash" || input.phase === "reveal";
}

/**
 * Pure decision: do not start the full Wave splash/timers until Accessibility
 * has answered reduce-motion (avoids starting full motion then cancelling).
 */
export function shouldDeferWaveCeremony(input: {
  motionReady: boolean;
}): boolean {
  return !input.motionReady;
}
