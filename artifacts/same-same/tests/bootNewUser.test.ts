/**
 * First-time sign-in: local profile without country must not sit on "checking".
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { signedInGatePath } from "../core/authGate";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");

test("signedInGatePath sends fresh accounts to country once boot is ready", () => {
  assert.equal(signedInGatePath({ ready: false, country: "needed" }), "/starting");
  assert.equal(signedInGatePath({ ready: false, country: "checking" }), "/starting");
  assert.equal(signedInGatePath({ ready: true, country: "needed" }), "/country");
  assert.equal(signedInGatePath({ ready: true, country: "known" }), "/home");
});

test("OAuth callback navigates to a gate route instead of /home behind inApp", () => {
  const callback = readFileSync(path.join(root, "app/callback.tsx"), "utf8");
  assert.match(callback, /signedInGatePath/);
  assert.doesNotMatch(callback, /router\.replace\("\/"\)/);
});

test("boot commits needed (not checking) when local profile has no country", () => {
  const appState = readFileSync(path.join(root, "state/AppState.tsx"), "utf8");
  assert.match(appState, /const bootCountry: CountryStatus = profile\.countryCode \? "known" : "needed"/);
  assert.doesNotMatch(
    appState,
    /country: profile\.countryCode \? "known" : "checking"/,
  );
});

test("boot effect does not restart when syncNow identity changes", () => {
  const appState = readFileSync(path.join(root, "state/AppState.tsx"), "utf8");
  assert.match(appState, /syncNowRef\.current/);
  assert.doesNotMatch(appState, /\[accountId, backend, bootAttempt, commit, save, syncNow\]/);
});

test("email code sign-in lands on the signed-in gate instead of blocked /home", () => {
  const signIn = readFileSync(path.join(root, "app/sign-in.tsx"), "utf8");
  assert.match(signIn, /enterSignedInGate/);
  assert.match(signIn, /navigateToSignedInGate/);
});

test("GateRedirect sends signed-in users without country to the country gate from any route", () => {
  const gate = readFileSync(path.join(root, "components/GateRedirect.tsx"), "utf8");
  assert.match(gate, /const inApp = ready && country === "known"/);
  assert.doesNotMatch(gate, /GATE_SEGMENTS\.has\(leaf\)\) return/);
  assert.match(gate, /leafStr === targetLeaf/);
  assert.match(gate, /SIGNED_IN_PUBLIC/);
  assert.match(gate, /onBlockedInApp/);
});