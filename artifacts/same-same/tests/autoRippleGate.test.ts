/**
 * Automatic background ripples must stay off; only explicit Match sends backend.offer.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");

test("only Match screen calls backend.offer", () => {
  const match = readFileSync(path.join(root, "app/match.tsx"), "utf8");
  assert.match(match, /backend\.offer\(/);
  const appState = readFileSync(path.join(root, "state/AppState.tsx"), "utf8");
  assert.doesNotMatch(appState, /backend\.offer\(/);
  assert.doesNotMatch(appState, /\breach\s*\(/);
});

test("sync loop does not auto-accept offers", () => {
  const appState = readFileSync(path.join(root, "state/AppState.tsx"), "utf8");
  assert.match(appState, /offersToAccept/);
  assert.match(appState, /acceptOffer loop removed/);
});