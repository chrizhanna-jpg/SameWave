/**
 * Clerk bootstrap: tolerate Render cold start when fetching clerk-config.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");

test("clerk-config attempt budget exceeds a single Render cold start", () => {
  const boot = readFileSync(path.join(root, "core/clerkBootstrap.ts"), "utf8");
  assert.match(boot, /CLERK_CONFIG_ATTEMPT_MS = 28_000/);
  assert.match(boot, /CLERK_CONFIG_ATTEMPTS = 3/);
});

test("hosted clerk-config returns publishable key", async () => {
  const res = await fetch("https://samewave.onrender.com/api/public/clerk-config", {
    cache: "no-store",
  });
  assert.equal(res.status, 200);
  const body = (await res.json()) as { publishableKey?: string };
  assert.match(body.publishableKey ?? "", /^pk_test_/);
});

test("session uses retried fetch and hosted publishable key fallback", () => {
  const session = readFileSync(path.join(root, "state/session.tsx"), "utf8");
  assert.match(session, /fetchClerkPublishableKeyFromApi/);
  assert.match(session, /wakingServer/);
  assert.doesNotMatch(session, /SERVER_KEY_TIMEOUT_MS/);
});

test("env falls back to hosted Clerk key when EXPO_PUBLIC is missing in release", () => {
  const env = readFileSync(path.join(root, "config/env.ts"), "utf8");
  assert.match(env, /HOSTED_CLERK_PUBLISHABLE_KEY/);
  assert.match(env, /if \(__DEV__\) return ""/);
  assert.match(env, /HOSTED_API = "https:\/\/samewave.onrender.com"/);
});

test("preview update script exports EXPO_PUBLIC API and Clerk vars", () => {
  const script = readFileSync(
    path.join(root, "../../scripts/eas-preview-update.sh"),
    "utf8",
  );
  assert.match(script, /EXPO_PUBLIC_API_URL/);
  assert.match(script, /EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY/);
  assert.match(script, /samewave\.onrender\.com/);
});

test("layout shows waking copy while clerk-config retries", () => {
  const layout = readFileSync(path.join(root, "app/_layout.tsx"), "utf8");
  assert.match(layout, /wakingServer/);
  assert.match(layout, /Waking SameWave's server/);
  assert.match(layout, /loading" && session\.wakingServer/);
});
