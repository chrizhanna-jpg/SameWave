import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

import { selectReachTargets } from "../core/reach";
import type { Candidate } from "../core/types";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");

const real = (id: string, score: number, extra: Partial<Candidate> = {}): Candidate => ({
  id,
  score,
  uri: `/api/photos/${id}/image`,
  createdAt: "2026-10-30T00:00:00Z",
  theme: "coffee",
  emotion: null,
  ...extra,
});

test("background reach skips wavedAtYou candidates when skipWavedAtYou is set", () => {
  const inbound = real("their-new", 12, { wavedAtYou: true });
  const peer = real("other", 11);
  const picked = selectReachTargets([inbound, peer], {
    minScore: 4,
    limit: 1,
    alreadyOffered: [],
    skipWavedAtYou: true,
  });
  assert.equal(picked.length, 1);
  assert.equal(picked[0]!.id, "other");
});

test("selectReachTargets keeps wavedAtYou when skipWavedAtYou is off (Match deck path)", () => {
  const inbound = real("their-new", 12, { wavedAtYou: true });
  const picked = selectReachTargets([inbound], {
    minScore: 4,
    limit: 1,
    alreadyOffered: [],
  });
  assert.equal(picked[0]!.id, "their-new");
});

test("background reach does not surface Wave-back alerts", () => {
  const appState = readFileSync(join(root, "state/AppState.tsx"), "utf8");
  assert.match(appState, /skipWavedAtYou:\s*true/);
  assert.doesNotMatch(appState, /incoming_ripple[\s\S]{0,120}Alert\.alert/);
  assert.match(appState, /incoming_ripple[\s\S]{0,80}continue/);
});