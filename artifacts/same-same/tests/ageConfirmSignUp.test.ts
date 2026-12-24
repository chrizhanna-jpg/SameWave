/**
 * 18+ confirmation is required before creating a SameWave account.
 * Returning email sign-in stays available without that checkbox.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  AGE_CONFIRM_LABEL,
  AGE_CONFIRM_MARKER,
  AGE_CONFIRM_REQUIRED,
  PRIVACY_POLICY_URL,
  canCreateAccount,
} from "../core/ageConfirm";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");

test("canCreateAccount requires an explicit 18+ confirmation", () => {
  assert.equal(canCreateAccount(false), false);
  assert.equal(canCreateAccount(true), true);
  assert.equal(AGE_CONFIRM_LABEL, "I confirm I am 18 or older");
  assert.equal(PRIVACY_POLICY_URL, "https://samewave.onrender.com/privacy");
});

test("sign-in screen shows 18+ confirmation and Privacy Policy before account creation", () => {
  const signIn = readFileSync(path.join(root, "app/sign-in.tsx"), "utf8");
  assert.match(signIn, /AGE_CONFIRM_MARKER/);
  assert.match(signIn, /samewave-18-plus-signup|AGE_CONFIRM_MARKER/);
  assert.match(signIn, /AGE_CONFIRM_LABEL/);
  assert.match(signIn, /PRIVACY_POLICY_URL/);
  assert.match(signIn, /accessibilityRole="checkbox"/);
  assert.match(signIn, /aria-checked=\{ageConfirmed\}/);
  assert.match(signIn, /canCreateAccount\(ageConfirmed\)/);
  assert.match(signIn, /signInWithGoogle/);
  assert.match(signIn, /beginSignUpWithEmailCode/);
  assert.match(signIn, /AGE_CONFIRM_REQUIRED/);
  // Returning email sign-in still starts with Clerk signIn.create, not the age gate.
  const sendEmail = signIn.slice(signIn.indexOf("const sendEmailCode"));
  const signInCreateAt = sendEmail.indexOf("signIn.create");
  const ageGateAt = sendEmail.indexOf("canCreateAccount(ageConfirmed)");
  assert.ok(signInCreateAt >= 0, "email sign-in still calls signIn.create");
  assert.ok(
    ageGateAt > signInCreateAt,
    "18+ confirmation is checked on the sign-up fallback, after returning sign-in",
  );
  assert.match(signIn, /enterSignedInGate/);
  assert.match(signIn, /useSignIn/);
  assert.match(signIn, /useSignUp/);
  assert.match(signIn, /Continue with Google/);
  assert.match(signIn, /Send code/);
});

test("18+ tickbox uses high-contrast unchecked and checked styles", () => {
  const signIn = readFileSync(path.join(root, "app/sign-in.tsx"), "utf8");
  const ageBox = signIn.slice(signIn.indexOf("ageBox:"), signIn.indexOf("ageBoxOn:"));
  const ageBoxOn = signIn.slice(signIn.indexOf("ageBoxOn:"), signIn.indexOf("ageCheck:"));
  assert.match(ageBox, /backgroundColor:\s*"#FFFFFF"/);
  assert.match(ageBox, /borderColor:\s*"#1F2937"/);
  assert.match(ageBox, /borderWidth:\s*2/);
  assert.match(ageBox, /borderRadius:\s*6/);
  assert.match(ageBox, /width:\s*22/);
  assert.match(ageBox, /height:\s*22/);
  assert.match(ageBoxOn, /backgroundColor:\s*"#28A0F8"/);
  assert.match(ageBoxOn, /borderColor:\s*"#28A0F8"/);
  assert.match(signIn, /ageCheck:\s*\{\s*color:\s*"#FFFFFF"\s*\}/);
  assert.match(signIn, /tone="white"/);
  assert.match(signIn, /I confirm I am 18 or older|AGE_CONFIRM_LABEL/);
});

test("RULES and MUST_KEEP record Chris 18+ approval", () => {
  const rules = readFileSync(path.join(root, "../../RULES.md"), "utf8");
  const must = readFileSync(path.join(root, "MUST_KEEP_UI.md"), "utf8");
  assert.match(rules, /18\+/);
  assert.match(rules, /23 Dec 2026/);
  assert.match(rules, /samewave-18-plus-signup/);
  assert.match(must, /I confirm I am 18 or older/);
  assert.match(must, /https:\/\/samewave\.onrender\.com\/privacy/);
  assert.equal(AGE_CONFIRM_MARKER, "samewave-18-plus-signup");
  assert.match(AGE_CONFIRM_REQUIRED, /18 or older/);
});
