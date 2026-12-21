import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  matchAwaitingDeckBottomSide,
  shouldPaintMatchBottomPlaceholder,
} from "../core/matchBottomPlaceholder";
import { MATCH_PASS_BLUR_RADIUS } from "../core/matchPassTransition";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

test("matchAwaitingDeckBottomSide mirrors mine with static blur, never blank canvas", () => {
  const side = matchAwaitingDeckBottomSide({
    myUri: "https://example.com/mine.jpg",
    myBundled: null,
    myPhotoId: "11111111-1111-4111-8111-111111111111",
  });
  assert.equal(side.uri, "https://example.com/mine.jpg");
  assert.equal(side.blurRadius, MATCH_PASS_BLUR_RADIUS);
  assert.equal(side.blurPreview, true);
  assert.equal(side.canvas, "dark");
});

test("shouldPaintMatchBottomPlaceholder covers first-open load and empty without passOutgoing", () => {
  assert.equal(
    shouldPaintMatchBottomPlaceholder({
      inboxDecision: false,
      candidate: null,
      deckLoading: true,
      deckEmpty: true,
      passOutgoing: null,
      load: "loading",
    }),
    true,
  );
  assert.equal(
    shouldPaintMatchBottomPlaceholder({
      inboxDecision: false,
      candidate: null,
      deckLoading: false,
      deckEmpty: true,
      passOutgoing: { id: "x" },
      load: "empty",
    }),
    false,
  );
  assert.equal(
    shouldPaintMatchBottomPlaceholder({
      inboxDecision: false,
      candidate: null,
      deckLoading: false,
      deckEmpty: true,
      passOutgoing: null,
      load: "empty",
    }),
    true,
  );
});

test("Match wires awaiting-deck placeholder and keeps pass blur through empty", () => {
  const match = readFileSync(path.join(root, "app/match.tsx"), "utf8");
  assert.match(match, /matchAwaitingDeckBottomSide/);
  assert.match(match, /shouldPaintMatchBottomPlaceholder/);
  assert.match(match, /Promise\.all\(\[[\s\S]*fetchDailyTopicOverride/);
  const emptyDeckBlock = match.slice(
    match.indexOf("if (more.length === 0)"),
    match.indexOf("setDeck(more)"),
  );
  assert.doesNotMatch(emptyDeckBlock, /finishPassMorph\(\)/);
  assert.match(match, /load === "error"\) finishPassMorph\(\{ revealActions: true \}\)/);
});