import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  MATCH_CANDIDATE_RESOLVE_MS,
  MATCH_PASS_BLUR_RADIUS,
  MATCH_PASS_FINDING_AFTER_MS,
  MATCH_PASS_FINDING_COPY,
  MATCH_PASS_MORPH_MS,
  MATCH_PASS_SHARPEN_MS,
  MATCH_PREVIEW_CROSSFADE_MS,
  shouldShowPassFindingCopy,
} from "../core/matchPassTransition";
import { PHOTO_BLUR_IN_RADIUS } from "../core/photoBlurIn";
import {
  PHOTO_BLUR_PREVIEW_HOLD_MS,
  PHOTO_PREVIEW_CROSSFADE_MS,
} from "../core/photoBlurPreview";

const here = path.dirname(fileURLToPath(import.meta.url));

test("pass finding copy only after the long-wait threshold", () => {
  assert.equal(shouldShowPassFindingCopy(0), false);
  assert.equal(shouldShowPassFindingCopy(MATCH_PASS_FINDING_AFTER_MS - 1), false);
  assert.equal(shouldShowPassFindingCopy(MATCH_PASS_FINDING_AFTER_MS), true);
  assert.equal(MATCH_PASS_FINDING_COPY, "Finding another moment…");
  assert.ok(MATCH_PASS_MORPH_MS < 500);
  assert.equal(MATCH_PASS_SHARPEN_MS, MATCH_CANDIDATE_RESOLVE_MS);
  assert.equal(MATCH_PASS_BLUR_RADIUS, PHOTO_BLUR_IN_RADIUS);
});

test("Match Pass blurs current, keeps outgoing under incoming, never empty black bottom", () => {
  const match = readFileSync(path.join(here, "../app/match.tsx"), "utf8");
  assert.match(match, /beginPassHold/);
  assert.match(match, /MATCH_PASS_FINDING_COPY/);
  assert.match(match, /bottomOutgoing/);
  assert.match(match, /onIncomingSoftReady/);
  assert.match(match, /MATCH_PASS_BLUR_RADIUS/);
  assert.match(match, /blurPreview: true/);
  // Pass starts the hold before advance so the current photo stays painted.
  const onPass = match.slice(match.indexOf("const onPass = async"));
  const holdAt = onPass.indexOf("beginPassHold(current)");
  const advanceAt = onPass.indexOf("advance(current.id)");
  assert.ok(holdAt >= 0 && advanceAt > holdAt);
  // Empty / error after Pass must clear “Finding another moment…”.
  assert.match(match, /load === "empty" \|\| load === "error"/);
  assert.match(match, /finishPassMorph\(\)/);
});

test("WaveJoin paints bottomOutgoing under the incoming bottom photo", () => {
  const join = readFileSync(path.join(here, "../components/WaveJoin.tsx"), "utf8");
  assert.match(join, /bottomOutgoing/);
  assert.match(join, /bottomOutgoingOpacity/);
  assert.match(join, /outgoingLayer/);
  assert.match(join, /onSoftReady/);
  assert.match(join, /colors\.surface/);
  assert.match(join, /\(bottom\.blurRadius \?\? blurRadius \?\? 0\) > 0 \? false : bottom\.blurIn/);
  // blurIn must force Photo (not web SVG), or Pass onSoftReady never fires for uri samples.
  assert.match(join, /bottomUseSvg = Boolean\(bottom\.uri\) && !bottomNeedsPhoto/);
  assert.doesNotMatch(join, /bottomUseSvg = Boolean\(bottom\.uri\) && \(Platform\.OS === "web"/);
});

test("Photo reports onSoftReady when blurIn soft frame reveals", () => {
  const photo = readFileSync(path.join(here, "../components/Photo.tsx"), "utf8");
  assert.match(photo, /onSoftReady/);
  assert.match(photo, /blurInHoldMs/);
  assert.match(photo, /softReadyNotified/);
});

test("Photo keeps sharp when Match Pass lengthens blurInHoldMs after soft-ready", () => {
  const photo = readFileSync(path.join(here, "../components/Photo.tsx"), "utf8");
  // After Pass morph, holdMs jumps from MATCH_PASS_SHARPEN_MS to PHOTO_BLUR_IN_MS
  // on the same uri — must advance blurElapsed so blurInRadiusAt stays sharp.
  assert.match(photo, /setBlurElapsed\(holdMs\)/);
  assert.match(photo, /\[blurIn, holdMs\]/);
  assert.match(photo, /stuck blurred after the first Pass/);
});

test("MatchBlurShot after-pass uses blurPreview (no opacity-0 gap)", () => {
  const shot = readFileSync(
    path.join(here, "../assets/test-photos/shots/MatchBlurShot.tsx"),
    "utf8",
  );
  assert.match(shot, /after-pass/);
  assert.match(shot, /blurPreview: true/);
});

test("Match Pass incoming shows deck-preview immediately; preview hold is zero", () => {
  assert.equal(PHOTO_BLUR_PREVIEW_HOLD_MS, 0);
  assert.equal(MATCH_CANDIDATE_RESOLVE_MS, 1500);
  assert.ok(MATCH_PREVIEW_CROSSFADE_MS >= 200 && MATCH_PREVIEW_CROSSFADE_MS <= 500);

  const photo = readFileSync(path.join(here, "../components/Photo.tsx"), "utf8");
  // HD may stay at opacity 0 until load, but deck-preview layer stays visible.
  assert.match(photo, /showPreviewLayer[\s\S]*previewOpacity/);
  assert.match(photo, /PHOTO_BLUR_PREVIEW_HOLD_MS/);

  const match = readFileSync(path.join(here, "../app/match.tsx"), "utf8");
  const incomingAt = match.indexOf("if (opts.incoming)");
  assert.ok(incomingAt >= 0);
  assert.match(match.slice(incomingAt, incomingAt + 400), /blurPreview: true/);
  assert.match(match, /MATCH_CANDIDATE_RESOLVE_MS/);
  assert.match(match, /prefetchMatchCandidateImages/);
  assert.match(match, /matchCandidatePhotoSide/);
  assert.match(match, /startIndex: index/);
  assert.match(match, /count: 3/);
});

test("MATCH_CANDIDATE_RESOLVE_MS is the single tune knob (~1.5s default)", () => {
  assert.equal(MATCH_CANDIDATE_RESOLVE_MS, 1500);
  assert.equal(MATCH_PASS_SHARPEN_MS, MATCH_CANDIDATE_RESOLVE_MS);
});
