import { useEffect, useState } from "react";
import { AccessibilityInfo, Platform } from "react-native";

/** Animations run off the JS thread on phones. The web has no such thread. */
export const NATIVE_DRIVER = Platform.OS !== "web";

export type MotionPreference = {
  /** True once AccessibilityInfo has answered (or failed closed). */
  ready: boolean;
  /** Prefer less / no motion. False until ready. */
  reduced: boolean;
};

/**
 * Motion preference with an explicit ready gate.
 *
 * Important: do not treat "unknown" as `reduced: false` and then flip to true —
 * that starts full Animated/timer sequences, cleanup stops them with
 * `finished: false`, and first-open-only guards leave the UI stuck (Wave blur).
 */
export function useMotionPreference(): MotionPreference {
  const [reduced, setReduced] = useState<boolean | null>(null);
  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((value) => {
        if (mounted) setReduced(Boolean(value));
      })
      .catch(() => {
        // Fail closed: assume motion OK so ceremonies still complete.
        if (mounted) setReduced(false);
      });
    const subscription = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      setReduced,
    );
    return () => {
      mounted = false;
      subscription.remove();
    };
  }, []);
  return {
    ready: reduced !== null,
    reduced: reduced === true,
  };
}

/**
 * True when the person has asked their phone for less motion.
 * Until Accessibility answers, returns false — prefer `useMotionPreference`
 * when starting a ceremony that must not race the first read.
 */
export function useReducedMotion(): boolean {
  return useMotionPreference().reduced;
}
