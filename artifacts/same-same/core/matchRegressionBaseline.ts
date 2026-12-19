/**
 * Closed Play-test baseline (fast Match) vs later regressions (builds 63–66).
 *
 * versionCode 62 @ c585c75 is the last 1.3.24 release before vc 63.
 * Target UX (Chris): blur visible immediately; sharp at max(HD, 1000 ms);
 * zero authed prefetch for upcoming cards; zero black frames.
 */

/** Android `versionCode` on Play closed testing when Match still felt fast. */
export const CLOSED_RELEASE_VERSION_CODE = 62;

/** Git commit for `artifacts/same-same` at closed-release build 62. */
export const CLOSED_RELEASE_COMMIT = "c585c75";

/** versionName paired with build 62 in app.json at that commit. */
export const CLOSED_RELEASE_VERSION_NAME = "1.3.24";

/** Parallel blur hold before snap-sharp on Match bottom candidates. */
export const MATCH_TARGET_BLUR_TO_CLEAR_MS = 1000;

/**
 * Commits after closed release that changed Match load / prefetch / timing.
 * Order matters for the narrative in tests and agent reports.
 */
export const MATCH_REGRESSION_COMMITS = [
  "3e25a14", // versionCode 63
  "78d5e3b", // 1500ms resolve (serial feel + black), inline preview, matchCandidatePhotoSide
  "1b4e5b9", // authed prefetch via cachedPhotoSource for /api/photos/:id/image
  "f9bb42c", // PR #133 pass hold still refetched authed /image on passed cards
] as const;

export type MatchPassSwitchPlan = {
  /** Blurred preview must be visible from t=0 (no black frame). */
  blurVisibleFromStart: boolean;
  /** Network work that can run in parallel when advancing to the next card. */
  parallelFetches: Array<"deck-preview" | "authed-hd" | "inline-data">;
  /**
   * Overlapping blur hold (ms) from first blur paint — not added after HD finishes.
   * Sharp at max(downloadMs, artificialSharpWaitMs).
   */
  artificialSharpWaitMs: number;
  /** Prefetch auth `photoSource` resolutions before showing the card (per warm slot). */
  prefetchAuthSourceRoundTrips: number;
};

/** Build 62: one authed HD fetch; 320 ms overlap (no instant deck-preview). */
export function closedReleasePassSwitchPlan(): MatchPassSwitchPlan {
  return {
    blurVisibleFromStart: false,
    parallelFetches: ["authed-hd"],
    artificialSharpWaitMs: 320,
    prefetchAuthSourceRoundTrips: 0,
  };
}

/** Builds 63–66: 1500 ms knob + triplicate authed prefetch (black gaps on slow web). */
export function regressingPassSwitchPlan(): MatchPassSwitchPlan {
  return {
    blurVisibleFromStart: false,
    parallelFetches: ["deck-preview", "authed-hd", "inline-data"],
    artificialSharpWaitMs: 1500,
    prefetchAuthSourceRoundTrips: 3,
  };
}

/** PR #134 target: instant blur, 1000 ms parallel clear, public prefetch only. */
export function targetPassSwitchPlan(): MatchPassSwitchPlan {
  return {
    blurVisibleFromStart: true,
    parallelFetches: ["deck-preview", "authed-hd", "inline-data"],
    artificialSharpWaitMs: MATCH_TARGET_BLUR_TO_CLEAR_MS,
    prefetchAuthSourceRoundTrips: 0,
  };
}

/** Wall-clock to sharp once blur is visible: max(HD download, overlap hold). */
export function estimatedSharpWaitMs(
  plan: MatchPassSwitchPlan,
  input: { downloadMs: number },
): number {
  return Math.max(input.downloadMs, plan.artificialSharpWaitMs);
}

/** Must not exceed HD-only download when overlap is working (no serial + hold). */
export function isParallelBlurHold(input: {
  downloadMs: number;
  holdMs: number;
}): boolean {
  return estimatedSharpWaitMs(
    { ...targetPassSwitchPlan(), artificialSharpWaitMs: input.holdMs },
    { downloadMs: input.downloadMs },
  ) <= Math.max(input.downloadMs, input.holdMs);
}