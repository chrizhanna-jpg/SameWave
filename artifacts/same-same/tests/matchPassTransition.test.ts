import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  MATCH_ACTIONS_REVEAL_AFTER_SOFT_MS,
  MATCH_CANDIDATE_RESOLVE_MS,
  MATCH_PASS_BLUR_RADIUS,
  MATCH_PASS_MORPH_MS,
  MATCH_PASS_SHARPEN_MS,
  MATCH_PREVIEW_CROSSFADE_MS,
} from "../core/matchPassTransition";
import { MATCH_TARGET_BLUR_TO_CLEAR_MS } from "../core/matchRegressionBaseline";
import { PHOTO_BLUR_IN_RADIUS } from "../core/photoBlurIn";
import {
  PHOTO_BLUR_PREVIEW_HOLD_MS,
  PHOTO_PREVIEW_CROSSFADE_MS,
} from "../core/photoBlurPreview";

const here = path.dirname(fileURLToPath(import.meta.url));

test("Pass morph uses ~1s parallel blur-to-clear on Match bottoms", () => {
  assert.equal(MATCH_CANDIDATE_RESOLVE_MS, MATCH_TARGET_BLUR_TO_CLEAR_MS);
  assert.equal(MATCH_PASS_SHARPEN_MS, 1000);
  assert.ok(MATCH_PASS_MORPH_MS >= 200);
  assert.equal(MATCH_PASS_BLUR_RADIUS, PHOTO_BLUR_IN_RADIUS);
  assert.ok(MATCH_PREVIEW_CROSSFADE_MS >= 200);
  assert.equal(MATCH_ACTIONS_REVEAL_AFTER_SOFT_MS, Math.round(MATCH_PASS_MORPH_MS / 2));
});

test("Match Pass blurs current, keeps outgoing under incoming, never empty black bottom", () => {
  const match = readFileSync(path.join(here, "../app/match.tsx"), "utf8");
  assert.match(match, /beginPassHold/);
  assert.doesNotMatch(match, /Finding another moment/);
  assert.match(match, /matchCandidateBlurHoldSide/);
  assert.match(match, /bottomOutgoing/);
  assert.match(match, /onIncomingSoftReady/);
  assert.match(match, /MATCH_PASS_BLUR_RADIUS/);
  assert.match(match, /blurPreview: true/);
  const onPass = match.slice(match.indexOf("const onPass = async"));
  const holdAt = onPass.indexOf("beginPassHold(current)");
  const advanceAt = onPass.indexOf("advance(current.id)");
  assert.ok(holdAt >= 0 && advanceAt > holdAt);
  assert.match(match, /load === "error"\) finishPassMorph/);
});

test("WaveJoin paints bottomOutgoing under the incoming bottom photo", () => {
  const join = readFileSync(path.join(here, "../components/WaveJoin.tsx"), "utf8");
  assert.match(join, /bottomOutgoing/);
  assert.match(join, /blurPreview=\{bottomOutgoing\.blurPreview\}/);
  assert.match(join, /bottomOutgoingOpacity/);
  assert.match(join, /outgoingLayer/);
  assert.match(join, /onSoftReady/);
  assert.match(join, /colors\.surface/);
  assert.match(join, /\(bottom\.blurRadius \?\? blurRadius \?\? 0\) > 0 \? false : bottom\.blurIn/);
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
  assert.ok(MATCH_PREVIEW_CROSSFADE_MS >= 200 && MATCH_PREVIEW_CROSSFADE_MS <= 500);

  const photo = readFileSync(path.join(here, "../components/Photo.tsx"), "utf8");
  assert.match(photo, /showPreviewLayer[\s\S]*previewOpacity/);
  assert.match(photo, /PHOTO_BLUR_PREVIEW_HOLD_MS/);

  const match = readFileSync(path.join(here, "../app/match.tsx"), "utf8");
  const incomingAt = match.indexOf("if (opts.incoming)");
  assert.ok(incomingAt >= 0);
  assert.match(match.slice(incomingAt, incomingAt + 400), /blurPreview: true/);
  assert.match(match, /prefetchMatchCandidateImages/);
  assert.match(match, /prefetchMatchDeckLead/);
  assert.match(match, /matchCandidatePhotoSide/);
  assert.match(match, /startIndex: index/);
  assert.match(match, /count: 3/);
});