import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  MATCH_PASS_ACTIONS_HIDE_MS,
  matchPassActionsRevealAtMs,
  simulateMatchPassActionsVisibility,
} from "../core/matchPassActions";
import { MATCH_CANDIDATE_RESOLVE_MS } from "../core/matchPassTransition";

const here = path.dirname(fileURLToPath(import.meta.url));

test("Pass actions hide for 500ms after tap — not tied to photo sharpen", () => {
  assert.equal(MATCH_PASS_ACTIONS_HIDE_MS, 500);
  assert.equal(MATCH_PASS_ACTIONS_HIDE_MS, Math.round(MATCH_CANDIDATE_RESOLVE_MS / 2));
  assert.equal(matchPassActionsRevealAtMs(0), 500);
  assert.equal(matchPassActionsRevealAtMs(120), 620);

  const timeline = simulateMatchPassActionsVisibility({
    passTapMs: 0,
    incomingSoftReadyMs: 80,
    incomingHdSharpMs: 1000,
  });
  const atReveal = timeline.find((s) => s.atMs === 500);
  assert.equal(atReveal?.actionsVisible, true);
  const atSharp = timeline.find((s) => s.atMs === 1000);
  assert.equal(atSharp?.actionsVisible, true);
  assert.ok(timeline.some((s) => s.atMs === 0 && !s.actionsVisible));
});

test("Match wires pass-tap action timer (not onIncomingSoftReady)", () => {
  const match = readFileSync(path.join(here, "../app/match.tsx"), "utf8");
  assert.match(match, /MATCH_PASS_ACTIONS_HIDE_MS/);
  assert.match(match, /scheduleMatchActionsReveal/);
  assert.match(match, /setMatchActionsRevealed\(false\)/);
  const onSoft = match.slice(match.indexOf("const onIncomingSoftReady"));
  assert.doesNotMatch(onSoft.slice(0, 600), /setMatchActionsRevealed\(true\)/);
  const showActionsLine = match.match(/const showActions =[^\n]+/)?.[0] ?? "";
  assert.match(showActionsLine, /matchActionsRevealed/);
});