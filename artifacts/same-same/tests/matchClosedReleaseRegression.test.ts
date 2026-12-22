import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  CLOSED_RELEASE_COMMIT,
  CLOSED_RELEASE_VERSION_CODE,
  MATCH_REGRESSION_COMMITS,
  MATCH_TARGET_BLUR_TO_CLEAR_MS,
  closedReleasePassSwitchPlan,
  estimatedSharpWaitMs,
  isParallelBlurHold,
  regressingPassSwitchPlan,
  targetPassSwitchPlan,
} from "../core/matchRegressionBaseline";
import {
  MATCH_CANDIDATE_RESOLVE_MS,
  MATCH_PASS_SHARPEN_MS,
} from "../core/matchPassTransition";
import {
  matchBottomCoverage,
  simulateMatchFirstOpen,
  simulatePassAuthDeniedOutgoing,
} from "../core/matchPassSlot";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

test("closed-release baseline is build 62 (1.3.24) before versionCode 63", () => {
  assert.equal(CLOSED_RELEASE_VERSION_CODE, 62);
  assert.equal(CLOSED_RELEASE_COMMIT, "c585c75");
  assert.ok(MATCH_REGRESSION_COMMITS.includes("78d5e3b"));
  assert.ok(MATCH_REGRESSION_COMMITS.includes("1b4e5b9"));
});

test("target plan: blur at t=0, sharp at max(HD, 1000ms), zero authed prefetch", () => {
  assert.equal(MATCH_CANDIDATE_RESOLVE_MS, MATCH_TARGET_BLUR_TO_CLEAR_MS);
  assert.equal(MATCH_PASS_SHARPEN_MS, 1000);

  const target = targetPassSwitchPlan();
  const regressed = regressingPassSwitchPlan();

  assert.equal(target.artificialSharpWaitMs, 1000);
  assert.equal(target.prefetchAuthSourceRoundTrips, 0);
  assert.equal(target.blurVisibleFromStart, true);
  assert.equal(regressed.prefetchAuthSourceRoundTrips, 3);

  assert.equal(estimatedSharpWaitMs(target, { downloadMs: 400 }), 1000);
  assert.equal(estimatedSharpWaitMs(target, { downloadMs: 2500 }), 2500);
  assert.notEqual(estimatedSharpWaitMs(target, { downloadMs: 2500 }), 3500);
  assert.ok(isParallelBlurHold({ downloadMs: 800, holdMs: 1000 }));
});

test("regressed 1500ms plan is not the target; authed prefetch is the extra cost", () => {
  const closed = closedReleasePassSwitchPlan();
  const target = targetPassSwitchPlan();
  assert.equal(closed.artificialSharpWaitMs, 320);
  assert.equal(regressingPassSwitchPlan().artificialSharpWaitMs, 1500);
  assert.equal(target.artificialSharpWaitMs, 1000);
});

test("no-black: first open covered once preview paints; pass outgoing uses public preview", () => {
  const withInline = simulateMatchFirstOpen({
    deckArrivesMs: 100,
    inlinePreviewAtDeck: true,
    previewLoadMs: 100,
    hdLoadMs: 4000,
  });
  assert.equal(
    withInline.find((s) => s.atMs === 100)?.covered,
    true,
    "inline blur visible as soon as deck arrives",
  );
  const beforePreview = withInline.filter((s) => s.atMs < 100);
  assert.ok(beforePreview.every((s) => !s.covered) || beforePreview.length === 0);

  const pass = simulatePassAuthDeniedOutgoing({ tapMs: 100, incomingPreviewMs: 120 });
  assert.ok(pass.every((s) => s.covered));
  assert.ok(pass.every((s) => !s.fetchesAuthedOutgoing));

  const cov = matchBottomCoverage({
    candidateKnown: true,
    blurPreview: true,
    previewPainted: true,
    hdPainted: false,
    passOutgoing: false,
    outgoingPreviewPainted: false,
    outgoingAuthedHd: false,
  });
  assert.equal(cov.covered, true);
});

test("Match UI wires 1000ms parallel blur hold and snappy pass actions", () => {
  const match = readFileSync(path.join(root, "app/match.tsx"), "utf8");
  assert.match(match, /blurInHoldMs: MATCH_CANDIDATE_RESOLVE_MS/);
  assert.match(match, /matchShowActions\(\{[\s\S]*actionsRevealed: matchActionsRevealed/);
  const deckLoad = readFileSync(path.join(root, "core/matchDeckLoad.ts"), "utf8");
  assert.match(deckLoad, /load === "ready" && !empty && input\.actionsRevealed/);
  assert.match(match, /useState\(true\)/);
  assert.match(match, /MATCH_PASS_ACTIONS_REVEAL_MS/);
  assert.doesNotMatch(match, /onBlurClear: onBottomPhotoBlurClear/);
  assert.match(match, /matchCandidateBlurHoldSide/);
});

test("prefetch stays public-only (no authed warm-up for upcoming cards)", () => {
  const prefetch = readFileSync(path.join(root, "core/matchCandidatePrefetch.ts"), "utf8");
  assert.doesNotMatch(prefetch, /photoSource/);
  assert.match(prefetch, /public deck-preview only/);
});