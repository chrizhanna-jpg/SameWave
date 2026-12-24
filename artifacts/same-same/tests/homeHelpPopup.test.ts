/**
 * Build 83: Home Help pop-up copy is separate from startup welcome.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  HOME_HELP_COPY_MARKER,
  HOME_HELP_INTRO_COPY,
} from "../core/homeHelpCopy";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");

const home = readFileSync(path.join(root, "app/(tabs)/home.tsx"), "utf8");
const helpPopup = readFileSync(path.join(root, "components/HomeHelpPopup.tsx"), "utf8");
const welcomePopup = readFileSync(path.join(root, "components/HomeWelcomePopup.tsx"), "utf8");

test("HOME_HELP intro copy and marker", () => {
  assert.equal(
    HOME_HELP_INTRO_COPY,
    "SameWave connects people who lived a similar moment. Take a photo, send a Ripple to someone whose moment feels like yours, and if they feel it too, you've caught a Wave. No names, no profiles, just a shared moment. A fleeting glance through a window into someone else's life, perhaps only separated by seconds, maybe on the other side of the planet.",
  );
  assert.equal(HOME_HELP_COPY_MARKER, "samewave-build-83-home-help-intro");
});

test("Home Help pop-up renders intro copy then 1-2-3 steps", () => {
  const helpCopy = readFileSync(path.join(root, "core/homeHelpCopy.ts"), "utf8");
  assert.match(helpPopup, /Welcome to SameWave/);
  assert.match(
    helpPopup,
    /Welcome to SameWave[\s\S]*\{HOME_HELP_INTRO_COPY\}[\s\S]*<HomeLoopStepsList/,
    "title, then intro paragraph, then 1-2-3 steps",
  );
  assert.match(helpPopup, /HOME_HELP_INTRO_COPY/);
  assert.match(helpPopup, /HomeLoopStepsList/);
  assert.match(helpCopy, /No names, no profiles, just a shared moment/);
  assert.match(home, /HomeHelpPopup/);
  assert.match(home, /setHelpOpen\(true\)/);
  assert.doesNotMatch(helpPopup, /Don't show again/);
});

test("Startup welcome pop-up stays separate and omits Help intro", () => {
  assert.match(welcomePopup, /Welcome to SameWave/);
  assert.match(welcomePopup, /Don't show again/);
  assert.match(welcomePopup, /HomeLoopStepsList/);
  assert.doesNotMatch(welcomePopup, /HomeHelpPopup/);
  assert.doesNotMatch(welcomePopup, /HOME_HELP_INTRO_COPY/);
  assert.doesNotMatch(welcomePopup, /No names, no profiles/);
  assert.doesNotMatch(welcomePopup, /connects people who captured the same moment/);
});