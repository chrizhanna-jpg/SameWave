/**
 * Closed Play-test baseline (fast Match) vs later regressions (builds 63–66).
 *
 * Chris: matching felt fast on the closed track before build 63 (1.3.24).
 * versionCode 62 @ c585c75 is the last 1.3.24 release before vc 63.
 */

/** Android `versionCode` on Play closed testing when Match still felt fast. */
export const CLOSED_RELEASE_VERSION_CODE = 62;

/** Git commit for `artifacts/same-same` at closed-release build 62. */
export const CLOSED_RELEASE_COMMIT = "c585c75";

/** versionName paired with build 62 in app.json at that commit. */
export const CLOSED_RELEASE_VERSION_NAME = "1.3.24";

/**
 * Commits after closed release that changed Match load / prefetch / timing.
 * Order matters for the narrative in tests and agent reports.
 */
export const MATCH_REGRESSION_COMMITS = [
  "3e25a14", // versionCode 63
  "78d5e3b", // MATCH_CANDIDATE_RESOLVE_MS 1500, inline preview, matchCandidatePhotoSide
  "1b4e5b9", // authed prefetch via cachedPhotoSource for /api/photos/:id/image
  "f9bb42c", // PR #133 pass hold blurPreview stack (still black on slow web)
] as const;

export type MatchPassSwitchPlan = {
  /** Network work that can run in parallel when advancing to the next card. */
  parallelFetches: Array<"deck-preview" | "authed-hd" | "inline-data">;
  /** Extra client timers beyond max(download, soft-hold). */
  artificialSharpWaitMs: number;
  /** Prefetch auth `photoSource` resolutions before showing the card (per warm slot). */
  prefetchAuthSourceRoundTrips: number;
};

/** Build 62: one authed HD fetch; soft hold 320ms overlapping download. */
export function closedReleasePassSwitchPlan(): MatchPassSwitchPlan {
  return {
    parallelFetches: ["authed-hd"],
    artificialSharpWaitMs: 320,
    prefetchAuthSourceRoundTrips: 0,
  };
}

/** Builds 63–66 path: preview + HD + 1500ms resolve + authed prefetch warm-ups. */
export function regressingPassSwitchPlan(): MatchPassSwitchPlan {
  return {
    parallelFetches: ["deck-preview", "authed-hd", "inline-data"],
    artificialSharpWaitMs: 1500,
    prefetchAuthSourceRoundTrips: 3,
  };
}

/**
 * Current target: closed-release parallelization + no-black preview,
 * without the 1500ms artificial sharpen or triplicate auth source prefetch.
 */
export function targetPassSwitchPlan(): MatchPassSwitchPlan {
  return {
    parallelFetches: ["deck-preview", "authed-hd", "inline-data"],
    artificialSharpWaitMs: 320,
    prefetchAuthSourceRoundTrips: 0,
  };
}

/** Wall-clock lower bound for “next card sharp” on a cold switch (ms). */
export function estimatedSharpWaitMs(
  plan: MatchPassSwitchPlan,
  input: { downloadMs: number },
): number {
  return Math.max(input.downloadMs, plan.artificialSharpWaitMs);
}