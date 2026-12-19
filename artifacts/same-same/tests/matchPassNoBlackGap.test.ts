import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  matchPassSlotHasCoverage,
  optimisticPassAdvanceIndex,
  simulateMatchFirstOpen,
  simulateMatchPassTap,
  simulatePassAuthDeniedOutgoing,
} from "../core/matchPassSlot";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");

test("optimistic Pass advances index without waiting on pass API", () => {
  const match = readFileSync(path.join(root, "app/match.tsx"), "utf8");
  const onPass = match.slice(match.indexOf("const onPass = async"));
  const holdAt = onPass.indexOf("beginPassHold(current)");
  const advanceAt = onPass.indexOf("advance(current.id)");
  const passApiAt = onPass.indexOf("backend.pass");
  assert.ok(holdAt >= 0 && advanceAt > holdAt);
  assert.ok(passApiAt > advanceAt);
  assert.doesNotMatch(onPass.slice(advanceAt, advanceAt + 400), /await backend\.pass/);
});

test("Pass hold routes outgoing through blur-hold side (no authed refetch)", () => {
  const match = readFileSync(path.join(root, "app/match.tsx"), "utf8");
  const holdAt = match.indexOf("if (opts.holdBlur)");
  assert.ok(holdAt >= 0);
  assert.match(match, /opts\.holdBlur[\s\S]*matchCandidateBlurHoldSide/);
  assert.doesNotMatch(match, /Finding another moment/);
});

test("first open stays covered once inline or deck-preview paints", () => {
  const withInline = simulateMatchFirstOpen({
    deckArrivesMs: 3100,
    inlinePreviewAtDeck: true,
    previewLoadMs: 3100,
    hdLoadMs: 12000,
  });
  assert.equal(
    withInline.find((s) => s.atMs === 3100)?.covered,
    true,
    "inline preview covers at deck arrival",
  );
  const networkPreview = simulateMatchFirstOpen({
    deckArrivesMs: 3100,
    inlinePreviewAtDeck: false,
    previewLoadMs: 3500,
    hdLoadMs: 12000,
  });
  const uncovered = networkPreview.filter((s) => !s.covered);
  assert.ok(
    uncovered.every((s) => s.atMs < 3500),
    `uncovered after preview: ${JSON.stringify(uncovered)}`,
  );
});

test("pass with 401 on outgoing never fetches authed HD for the passed card", () => {
  const timeline = simulatePassAuthDeniedOutgoing({
    tapMs: 100,
    incomingPreviewMs: 600,
  });
  assert.ok(timeline.every((s) => s.covered), JSON.stringify(timeline));
  assert.ok(timeline.every((s) => !s.fetchesAuthedOutgoing));
});

test("Photo does not fire Pass morph before deck-preview actually loads", () => {
  const photo = readFileSync(path.join(root, "components/Photo.tsx"), "utf8");
  assert.doesNotMatch(
    photo,
    /if \(!inlinePreview \|\| !showPreviewLayer\) return;\s*onPreviewLoaded\(\)/,
  );
  assert.match(photo, /onLoad=\{onPreviewLoaded\}/);
});

test("slow pass API + slow preview fetches never leave the slot uncovered", () => {
  const timeline = simulateMatchPassTap({
    passApiDelayMs: 2000,
    previewLoadDelayMs: 400,
    hdLoadDelayMs: 1800,
    optimisticAdvance: true,
    holdKeepsPreview: true,
  });
  const uncovered = timeline.filter((step) => !step.covered);
  assert.deepEqual(
    uncovered,
    [],
    `uncovered steps: ${JSON.stringify(uncovered, null, 2)}`,
  );
});

test("blocking pass API without optimistic advance still covers hold until advance", () => {
  const timeline = simulateMatchPassTap({
    passApiDelayMs: 2000,
    previewLoadDelayMs: 50,
    hdLoadDelayMs: 200,
    optimisticAdvance: false,
    holdKeepsPreview: true,
  });
  for (const step of timeline.filter((s) => s.atMs < 2000)) {
    assert.equal(
      matchPassSlotHasCoverage(step.slot),
      true,
      `at ${step.atMs}ms phase=${step.slot.phase}`,
    );
  }
});

test("optimisticPassAdvanceIndex matches deck length", () => {
  const deck = [
    { id: "a", score: 1, uri: "", createdAt: null, theme: null, emotion: null },
    { id: "b", score: 1, uri: "", createdAt: null, theme: null, emotion: null },
  ];
  assert.equal(optimisticPassAdvanceIndex(0, deck), 1);
  assert.equal(optimisticPassAdvanceIndex(1, deck), null);
});