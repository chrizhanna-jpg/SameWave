/**
 * Post-OAuth and starting-gate escape hatches (Clerk + AppState boot).
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");

test("callback finishes loading and avoids repeat redirects", () => {
  const callback = readFileSync(path.join(root, "app/callback.tsx"), "utf8");
  assert.match(callback, /OAUTH_CALLBACK_FALLBACK_MS\s*=\s*4_000/);
  assert.match(callback, /session\.status === "loading"/);
  assert.match(callback, /callbackNavigationDone/);
  assert.match(callback, /router\.replace\("\/"\)/);
});

test("starting offers retry and sign-out when country stays checking", () => {
  const starting = readFileSync(path.join(root, "app/starting.tsx"), "utf8");
  assert.match(starting, /COUNTRY_CHECK_STUCK_MS\s*=\s*30_000/);
  assert.match(starting, /country === "checking"/);
  assert.match(starting, /onSignOut=\{signOut\}/);
  assert.match(starting, /session\.signOut\(\)/);
});

test("Waiting renders optional sign-out control", () => {
  const waiting = readFileSync(path.join(root, "components/Waiting.tsx"), "utf8");
  assert.match(waiting, /onSignOut\?:/);
  assert.match(waiting, /label="Sign out"/);
});

test("boot failure paths do not leave country on checking", () => {
  const appState = readFileSync(path.join(root, "state/AppState.tsx"), "utf8");
  assert.match(appState, /const stillCurrent = \(\) => !cancelled && dataRef\.current\.accountId === accountId/);
  assert.match(appState, /country: "needed"/);
  assert.doesNotMatch(
    appState,
    /country: current\.country === "known" \? "known" : "checking"/,
  );
  assert.match(
    appState,
    /current\.country === "checking" \? \{ \.\.\.current, country: "needed" \}/,
  );
});

test("Frost card uses solid fill on Android instead of empty blur", () => {
  const frost = readFileSync(path.join(root, "components/Frost.tsx"), "utf8");
  assert.match(frost, /solidCardOnAndroid/);
  assert.match(frost, /Platform\.OS === "android" && kind === "card"/);
  assert.match(frost, /backgroundColor: solidCardOnAndroid \? colors\.surface/);
});