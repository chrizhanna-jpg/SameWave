/**
 * Denied-notification settings nudge: rate-limit + wiring.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  afterPushDeniedNotNow,
  afterPushDeniedNudgeShown,
  EMPTY_PUSH_DENIED_NUDGE,
  PUSH_DENIED_NUDGE_BODY,
  PUSH_DENIED_NUDGE_INTERVAL_MS,
  PUSH_DENIED_NUDGE_MAX_NOT_NOW,
  PUSH_DENIED_NUDGE_NOT_NOW,
  PUSH_DENIED_NUDGE_OPEN_SETTINGS,
  PUSH_DENIED_NUDGE_TITLE,
  shouldOfferPushDeniedNudge,
} from "../core/pushDeniedNudge";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");

test("nudge is allowed when never shown", () => {
  assert.equal(shouldOfferPushDeniedNudge(EMPTY_PUSH_DENIED_NUDGE, 1_000), true);
});

test("nudge waits 3 days after a show", () => {
  const shown = afterPushDeniedNudgeShown(EMPTY_PUSH_DENIED_NUDGE, 10_000);
  assert.equal(shown.lastShownAt, 10_000);
  assert.equal(shouldOfferPushDeniedNudge(shown, 10_000 + 1000), false);
  assert.equal(
    shouldOfferPushDeniedNudge(shown, 10_000 + PUSH_DENIED_NUDGE_INTERVAL_MS - 1),
    false,
  );
  assert.equal(
    shouldOfferPushDeniedNudge(shown, 10_000 + PUSH_DENIED_NUDGE_INTERVAL_MS),
    true,
  );
});

test("three Not nows permanently stop the nudge", () => {
  let state = EMPTY_PUSH_DENIED_NUDGE;
  for (let i = 0; i < PUSH_DENIED_NUDGE_MAX_NOT_NOW; i += 1) {
    state = afterPushDeniedNotNow(state);
  }
  assert.equal(state.notNowCount, 3);
  assert.equal(shouldOfferPushDeniedNudge(state, Date.now() + 99e9), false);
  // Further Not nows do not climb forever.
  assert.equal(afterPushDeniedNotNow(state).notNowCount, 3);
});

test("copy explains ripples and Waves", () => {
  assert.match(PUSH_DENIED_NUDGE_TITLE, /notification/i);
  assert.match(PUSH_DENIED_NUDGE_BODY, /ripples you/i);
  assert.match(PUSH_DENIED_NUDGE_BODY, /Wave/i);
  assert.equal(PUSH_DENIED_NUDGE_OPEN_SETTINGS, "Open settings");
  assert.equal(PUSH_DENIED_NUDGE_NOT_NOW, "Not now");
});

test("modal opens OS settings and wires Not now", () => {
  const modal = readFileSync(
    path.join(root, "components/PushDeniedNudgeModal.tsx"),
    "utf8",
  );
  assert.match(modal, /Linking\.openSettings/);
  assert.match(modal, /PUSH_DENIED_NUDGE_OPEN_SETTINGS/);
  assert.match(modal, /PUSH_DENIED_NUDGE_NOT_NOW/);
  assert.match(modal, /onOpenSettings/);
  assert.match(modal, /onNotNow/);
});

test("AppState considers post-ripple and waves; resume re-registers", () => {
  const app = readFileSync(path.join(root, "state/AppState.tsx"), "utf8");
  assert.match(app, /considerPushPrompt/);
  assert.match(app, /"post-ripple"/);
  assert.match(app, /"waves"/);
  assert.match(app, /presentPushDeniedNudge/);
  assert.match(app, /dismissPushDeniedNudge/);
  assert.match(app, /readPushDeniedNudgeState/);
  assert.match(app, /NativeAppState\.addEventListener\("change"/);
  assert.match(app, /registerPushToken/);
  assert.match(app, /enablePushes\(\{\s*ask:\s*false\s*\}\)/);
  // Undetermined still uses the existing ask path after first Ripple.
  assert.match(app, /askForPushes/);
  assert.match(app, /pushAsked/);
});

test("Home and Ripple splash trigger post-ripple; Waves triggers on pending/new", () => {
  const home = readFileSync(path.join(root, "app/(tabs)/home.tsx"), "utf8");
  const compose = readFileSync(path.join(root, "components/ComposeRipple.tsx"), "utf8");
  const waves = readFileSync(path.join(root, "app/(tabs)/waves.tsx"), "utf8");
  const layout = readFileSync(path.join(root, "app/_layout.tsx"), "utf8");
  assert.match(home, /considerPushPrompt\("post-ripple"\)/);
  assert.match(compose, /considerPushPrompt\("post-ripple"\)/);
  assert.match(waves, /considerPushPrompt\("waves"\)/);
  assert.match(waves, /newWaves/);
  assert.match(layout, /PushDeniedNudgeHost/);
  assert.match(layout, /PushDeniedNudgeModal/);
});

test("prefs key is versioned AsyncStorage", () => {
  const prefs = readFileSync(
    path.join(root, "device/pushDeniedNudgePrefs.ts"),
    "utf8",
  );
  assert.match(prefs, /AsyncStorage/);
  assert.match(prefs, /samewave\.pushDeniedNudge\.v1/);
});
