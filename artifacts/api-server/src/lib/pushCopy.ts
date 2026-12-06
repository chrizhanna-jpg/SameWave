/**
 * Push notification copy — keep aligned with
 * `artifacts/same-same/data/waveRippleGlossary.ts` (`PUSH_COPY`).
 */
export const PUSH_COPY = {
  pending: {
    title: "💧 Someone sent you a ripple",
    body: "They think your moments match. If you agree, make a wave in Making Waves.",
    categoryId: "ripple_incoming",
  },
  mutual: {
    title: "🌊 You made a wave!",
    body: "You both agreed your moments matched. See it in Waves.",
    categoryId: "wave_mutual",
  },
} as const;
