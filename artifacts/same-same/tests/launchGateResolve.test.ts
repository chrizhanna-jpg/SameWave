/**
 * Launch must not sit on blocked /home when Clerk is still loading or signed out.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { isBlockedInAppPath, isInAppSegmentLeaf } from "../core/gateRoutes";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");

test("isBlockedInAppPath marks tab and compose routes, not sign-in gates", () => {
  assert.equal(isBlockedInAppPath("/home"), true);
  assert.equal(isBlockedInAppPath("/(tabs)/home"), true);
  assert.equal(isBlockedInAppPath("/capture"), true);
  assert.equal(isBlockedInAppPath("/sign-in"), false);
  assert.equal(isBlockedInAppPath("/starting"), false);
  assert.equal(isBlockedInAppPath("/callback"), false);
  assert.equal(isBlockedInAppPath("/how-it-works"), false);
});

test("isInAppSegmentLeaf covers tab screens", () => {
  assert.equal(isInAppSegmentLeaf("home"), true);
  assert.equal(isInAppSegmentLeaf("(tabs)"), true);
  assert.equal(isInAppSegmentLeaf("sign-in"), false);
});

test("GateRedirect sends loading/signed-out users off blocked in-app paths", () => {
  const gate = readFileSync(path.join(root, "components/GateRedirect.tsx"), "utf8");
  assert.match(gate, /usePathname/);
  assert.match(gate, /isBlockedInAppPath/);
  assert.match(gate, /isAuthPublicPath/);
  assert.match(gate, /session\.status !== "signedIn"/);
  assert.match(gate, /router\.replace\(signIn\)/);
});

test("LaunchAuthResolve bounds Clerk loading and clears OAuth lock", () => {
  const resolve = readFileSync(path.join(root, "components/LaunchAuthResolve.tsx"), "utf8");
  assert.match(resolve, /CLERK_LOADING_RESOLVE_MS/);
  assert.match(resolve, /session\.wakingServer/);
  assert.match(resolve, /resetCallbackNavigationLock/);
  assert.match(resolve, /session\.signOut/);
  assert.match(resolve, /router\.replace\("\/sign-in"\)/);
});

test("session signs out when Clerk reports signed-in without userId", () => {
  const session = readFileSync(path.join(root, "state/session.tsx"), "utf8");
  assert.match(session, /!auth\.isSignedIn \|\| auth\.userId/);
  assert.match(session, /void auth\.signOut\(\)/);
});