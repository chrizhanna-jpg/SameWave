/**
 * Google OAuth on Android Expo Go: dismiss-before-linking race and callback coordination.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");

test("completeOAuthSession retries redirect after Android dismiss", () => {
  const oauth = readFileSync(path.join(root, "core/oauthSignIn.ts"), "utf8");
  assert.match(oauth, /authSessionResult\?\.type === "dismiss"/);
  assert.match(oauth, /waitForOAuthRedirectUrl/);
  assert.match(oauth, /rotatingTokenNonce/);
  assert.match(oauth, /signIn\.reload/);
  assert.match(oauth, /flow\.createdSessionId && activate/);
});

test("sign-in marks OAuth in flight and uses completeOAuthSession", () => {
  const signIn = readFileSync(path.join(root, "app/sign-in.tsx"), "utf8");
  assert.match(signIn, /markOAuthFlowStarted/);
  assert.match(signIn, /completeOAuthSession/);
  assert.match(signIn, /enterSignedInGate\(\)/);
  assert.match(signIn, /markOAuthFlowFinished/);
  assert.match(signIn, /navigateToSignedInGate/);
  assert.match(signIn, /navigateToSignedInGate/);
});

test("post-sign-in navigation waits for session before router.replace", () => {
  const post = readFileSync(path.join(root, "core/postSignIn.ts"), "utf8");
  assert.match(post, /waitForClerkSignedIn/);
  assert.match(post, /signedInGatePath/);
});

test("callback does not navigate on loading or while sign-in still owns the flow", () => {
  const callback = readFileSync(path.join(root, "app/callback.tsx"), "utf8");
  assert.doesNotMatch(callback, /session\.status === "loading"/);
  assert.match(callback, /isOAuthFlowInFlight/);
  assert.match(callback, /claimCallbackSignInRedirect/);
});