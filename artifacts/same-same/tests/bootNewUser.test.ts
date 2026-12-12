/**
 * First-time sign-in: local profile without country must not sit on "checking".
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { signedInGatePath, signedInOnCorrectGate } from "../core/authGate";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");

test("signedInGatePath sends fresh accounts to home once boot is ready", () => {
  assert.equal(signedInGatePath({ ready: false, country: "needed" }), "/starting");
  assert.equal(signedInGatePath({ ready: false, country: "checking" }), "/starting");
  assert.equal(signedInGatePath({ ready: true, country: "needed" }), "/home");
  assert.equal(signedInGatePath({ ready: true, country: "known" }), "/home");
});

test("signedInOnCorrectGate expects starting while profile country is still checking", () => {
  assert.equal(
    signedInOnCorrectGate({
      ready: true,
      country: "checking",
      pathname: "/home",
      leaf: "home",
    }),
    false,
  );
  assert.equal(
    signedInOnCorrectGate({
      ready: true,
      country: "checking",
      pathname: "/starting",
      leaf: "starting",
    }),
    true,
  );
});

test("OAuth callback navigates to a gate route instead of /home behind inApp", () => {
  const callback = readFileSync(path.join(root, "app/callback.tsx"), "utf8");
  assert.match(callback, /signedInGatePath/);
  assert.doesNotMatch(callback, /router\.replace\("\/"\)/);
});

test("boot stays on checking until /users/me when local profile has no country", () => {
  const appState = readFileSync(path.join(root, "state/AppState.tsx"), "utf8");
  assert.match(
    appState,
    /const bootCountry: CountryStatus = profile\.countryCode \? "known" : "checking"/,
  );
  assert.match(appState, /backend\.getCountry\(\)/);
  assert.match(appState, /country: "known"/);
});

test("boot defers country fetch when Clerk has no API token yet", () => {
  const appState = readFileSync(path.join(root, "state/AppState.tsx"), "utf8");
  assert.match(appState, /waitForBootToken/);
  assert.match(appState, /countryErrorKind === "signed-out"/);
  assert.match(appState, /deferCountryNeeded/);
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

test("GateRedirect lets signed-in users into tabs once boot is ready", () => {
  const gate = readFileSync(path.join(root, "components/GateRedirect.tsx"), "utf8");
  assert.match(gate, /const inApp = ready/);
  assert.match(gate, /signedInOnCorrectGate/);
  assert.match(gate, /SIGNED_IN_PUBLIC/);
  assert.match(gate, /onBlockedInApp/);
});