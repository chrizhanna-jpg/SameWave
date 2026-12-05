import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

test("app.json wires expo-updates for EAS (auto-check off)", () => {
  const app = JSON.parse(readFileSync(path.join(root, "app.json"), "utf8")) as {
    expo: Record<string, unknown>;
  };
  const updates = app.expo.updates as Record<string, string>;
  const runtimeVersion = app.expo.runtimeVersion as Record<string, string>;
  assert.equal(updates.checkAutomatically, "NEVER");
  assert.match(String(updates.url), /^https:\/\/u\.expo\.dev\//);
  assert.equal(runtimeVersion.policy, "appVersion");
  assert.ok((app.expo.extra as { eas: { projectId: string } }).eas.projectId);
});

test("production build uses production channel; preview updates stay on preview", () => {
  const eas = JSON.parse(readFileSync(path.join(root, "eas.json"), "utf8")) as {
    build: Record<string, { channel?: string; env?: Record<string, string> }>;
  };
  assert.equal(eas.build.production.channel, "production");
  assert.equal(eas.build.preview.channel, "preview");
  assert.doesNotMatch(JSON.stringify(eas.build.production.env ?? {}), /DEMO_INBOX/);
});

test("preview publish script targets preview branch with demo inbox env", () => {
  const sh = readFileSync(path.join(root, "scripts/eas-preview-update.sh"), "utf8");
  assert.match(sh, /--branch preview/);
  assert.match(sh, /--environment preview/);
  assert.match(sh, /EXPO_PUBLIC_DEMO_INBOX=1/);
  assert.match(sh, /samewave\.onrender\.com/);
  assert.doesNotMatch(sh, /EXPO_PUBLIC_CLERK_SSO_REDIRECT/);
});