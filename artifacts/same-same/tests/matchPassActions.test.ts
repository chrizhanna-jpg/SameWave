import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  MATCH_PASS_ACTIONS_FALLBACK_HIDE_MS,
  MATCH_PASS_ACTIONS_REVEAL_ON_BLUR_CLEAR,
  matchPassActionsExtraDelayAfterPhotoClearMs,
  matchPassActionsRevealAtMs,
  simulateMatchPassActionsVisibility,
} from "../core/matchPassActions";
import { MATCH_CANDIDATE_RESOLVE_MS } from "../core/matchPassTransition";

const here = path.dirname(fileURLToPath(import.meta.url));

test("Pass actions reappear on bottom photo blur-clear — not on pass-tap timer or HD alone", () => {
  assert.equal(MATCH_PASS_ACTIONS_REVEAL_ON_BLUR_CLEAR, true);
  assert.equal(MATCH_PASS_ACTIONS_FALLBACK_HIDE_MS, 500);
  assert.equal(MATCH_PASS_ACTIONS_FALLBACK_HIDE_MS, Math.round(MATCH_CANDIDATE_RESOLVE_MS / 2));

  assert.equal(
    matchPassActionsRevealAtMs({ passTapMs: 0, photoBlurClearMs: 320 }),
    320,
  );
  assert.equal(
    matchPassActionsExtraDelayAfterPhotoClearMs({
      photoBlurClearMs: 320,
      actionsRevealMs: 320,
    }),
    0,
  );
  assert.ok(
    matchPassActionsExtraDelayAfterPhotoClearMs({
      photoBlurClearMs: 320,
      actionsRevealMs: 900,
    }) >= 500,
  );

  const timeline = simulateMatchPassActionsVisibility({
    passTapMs: 0,
    incomingSoftReadyMs: 80,
    photoBlurClearMs: 1000,
    incomingHdSharpMs: 2200,
  });
  const atReveal = timeline.find((s) => s.atMs === 1000);
  assert.equal(atReveal?.actionsVisible, true);
  assert.equal(atReveal?.gate, "photo_blur_clear");
  const afterHd = timeline.find((s) => s.atMs === 2200);
  assert.equal(afterHd?.actionsVisible, true);
  assert.ok(timeline.some((s) => s.atMs === 0 && !s.actionsVisible));
});

test("Match wires photo blur-clear reveal (not onIncomingSoftReady, not fixed pass timer)", () => {
  const match = readFileSync(path.join(here, "../app/match.tsx"), "utf8");
  assert.match(match, /onBottomPhotoBlurClear/);
  assert.match(match, /onBlurClear: onBottomPhotoBlurClear/);
  assert.match(match, /revealMatchActions/);
  assert.match(match, /MATCH_PASS_ACTIONS_REVEAL_ON_BLUR_CLEAR/);
  const onSoft = match.slice(match.indexOf("const onIncomingSoftReady"));
  assert.doesNotMatch(onSoft.slice(0, 600), /setMatchActionsRevealed\(true\)/);
  assert.doesNotMatch(onSoft.slice(0, 600), /revealMatchActions/);
  const showActionsLine = match.match(/const showActions =[^\n]+/)?.[0] ?? "";
  assert.match(showActionsLine, /matchActionsRevealed/);
  assert.match(match, /scheduleMatchActionsFallbackReveal/);
});