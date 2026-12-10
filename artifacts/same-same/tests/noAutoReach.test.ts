import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const appState = readFileSync(path.join(here, "../state/AppState.tsx"), "utf8");
const reach = readFileSync(path.join(here, "../core/reach.ts"), "utf8");

test("runSync never sends same-votes in the background", () => {
  const runSyncBlock = appState.slice(
    appState.indexOf("const runSync = useCallback"),
    appState.indexOf("const syncNow = useCallback"),
  );
  assert.doesNotMatch(runSyncBlock, /\bbackend\.offer\(/);
  assert.doesNotMatch(appState, /TRAVEL_POLL_MS/);
  assert.doesNotMatch(appState, /const reach = useCallback/);
  assert.doesNotMatch(reach, /selectReachTargets/);
  assert.doesNotMatch(reach, /reachDecision/);
});