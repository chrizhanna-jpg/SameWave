import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  CLOSED_RELEASE_COMMIT,
  CLOSED_RELEASE_VERSION_CODE,
  MATCH_REGRESSION_COMMITS,
  closedReleasePassSwitchPlan,
  estimatedSharpWaitMs,
  regressingPassSwitchPlan,
  targetPassSwitchPlan,
} from "../core/matchRegressionBaseline";
import {
  MATCH_PASS_MORPH_MS,
  MATCH_PASS_SHARPEN_MS,
} from "../core/matchPassTransition";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

test("closed-release baseline is build 62 (1.3.24) before versionCode 63", () => {
  assert.equal(CLOSED_RELEASE_VERSION_CODE, 62);
  assert.equal(CLOSED_RELEASE_COMMIT, "c585c75");
  assert.ok(MATCH_REGRESSION_COMMITS.includes("78d5e3b"));
  assert.ok(MATCH_REGRESSION_COMMITS.includes("1b4e5b9"));
});

test("target plan restores closed-release sharp wait, not 78d5e3b 1500ms resolve", () => {
  const closed = closedReleasePassSwitchPlan();
  const regressed = regressingPassSwitchPlan();
  const target = targetPassSwitchPlan();

  assert.equal(closed.artificialSharpWaitMs, 320);
  assert.equal(regressed.artificialSharpWaitMs, 1500);
  assert.equal(target.artificialSharpWaitMs, MATCH_PASS_SHARPEN_MS);
  assert.equal(target.prefetchAuthSourceRoundTrips, 0);
  assert.equal(regressed.prefetchAuthSourceRoundTrips, 3);

  const downloadMs = 800;
  assert.equal(estimatedSharpWaitMs(regressed, { downloadMs }), 1500);
  assert.equal(estimatedSharpWaitMs(target, { downloadMs }), 800);
  assert.equal(estimatedSharpWaitMs(closed, { downloadMs }), 800);
});

test("Match UI uses build-62 morph/sharpen timings and no MATCH_CANDIDATE_RESOLVE_MS hold", () => {
  assert.equal(MATCH_PASS_MORPH_MS, 280);
  assert.equal(MATCH_PASS_SHARPEN_MS, 320);

  const match = readFileSync(path.join(root, "app/match.tsx"), "utf8");
  assert.doesNotMatch(match, /MATCH_CANDIDATE_RESOLVE_MS/);
  assert.doesNotMatch(match, /blurInHoldMs:\s*1500/);
  assert.match(match, /matchCandidateBlurHoldSide/);
});

test("prefetch regression from 1b4e5b9 is reverted in matchCandidatePrefetch", () => {
  const prefetch = readFileSync(path.join(root, "core/matchCandidatePrefetch.ts"), "utf8");
  assert.doesNotMatch(prefetch, /photoSource/);
  assert.match(prefetch, /public deck-preview only/);
});