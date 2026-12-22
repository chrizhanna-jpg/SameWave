/**
 * Builds 67–83 snappy Match button timing, restored 21 Dec 2026.
 * Executable state transitions — not source-string greps.
 */
import assert from "node:assert/strict";
import { test } from "node:test";

import {
  BUILD_87_MATCH_BUTTONS_SNAPPY_MARKER,
  MATCH_BLUR_HOLD_MS,
  MATCH_PASS_ACTIONS_REVEAL_MS,
  hideMatchPassActionsOnSkip,
  matchPassMorphRevealMs,
  openMatchPassActions,
  revealMatchPassActionsOnMorph,
  tickMatchPassActions,
} from "../core/matchPassActions";
import {
  MATCH_CANDIDATE_RESOLVE_MS,
  MATCH_PASS_MORPH_MS,
  MATCH_PREVIEW_CROSSFADE_MS,
} from "../core/matchPassTransition";

test("Match buttons start visible when Match opens", () => {
  const opened = openMatchPassActions();
  assert.equal(opened.visible, true);
  assert.equal(opened.safetyAtMs, null);
  assert.equal(BUILD_87_MATCH_BUTTONS_SNAPPY_MARKER, "samewave-build-87-match-buttons-snappy");
});

test("Skip hides buttons, then finishPassMorph shows them at ~280ms", () => {
  assert.equal(MATCH_PASS_MORPH_MS, 280);
  assert.equal(matchPassMorphRevealMs(), 280);

  let state = openMatchPassActions();
  state = hideMatchPassActionsOnSkip(0);
  assert.equal(state.visible, false);
  assert.equal(state.safetyAtMs, 500);

  // Still hidden during the morph.
  state = tickMatchPassActions(state, 279);
  assert.equal(state.visible, false);

  // Morph completes at ~280ms — buttons return immediately, safety cancelled.
  state = revealMatchPassActionsOnMorph(state);
  assert.equal(state.visible, true);
  assert.equal(state.safetyAtMs, null);

  // A later safety tick must not hide them again.
  state = tickMatchPassActions(state, 500);
  assert.equal(state.visible, true);
});

test("500ms safety reveals buttons if finishPassMorph never fires", () => {
  assert.equal(MATCH_PASS_ACTIONS_REVEAL_MS, 500);

  let state = hideMatchPassActionsOnSkip(0);
  state = tickMatchPassActions(state, 499);
  assert.equal(state.visible, false);

  // Morph never completed, or the animation settled with finished:false.
  state = tickMatchPassActions(state, 500);
  assert.equal(state.visible, true);
  assert.equal(state.safetyAtMs, null);
});

test("photo blur hold stays 1000ms and does not gate button reveal", () => {
  assert.equal(MATCH_BLUR_HOLD_MS, 1000);
  assert.equal(MATCH_CANDIDATE_RESOLVE_MS, 1000);
  assert.equal(MATCH_PREVIEW_CROSSFADE_MS, 220);

  let state = hideMatchPassActionsOnSkip(0);
  state = revealMatchPassActionsOnMorph(state);
  // Buttons are already back at morph time, well before the 1s blur hold ends.
  assert.equal(state.visible, true);
  assert.ok(MATCH_PASS_MORPH_MS < MATCH_BLUR_HOLD_MS);
  assert.ok(MATCH_PASS_ACTIONS_REVEAL_MS < MATCH_BLUR_HOLD_MS);
});
