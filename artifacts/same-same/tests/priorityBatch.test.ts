import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { liveIdeaChips } from "../core/homeIdeaChips";
import { POST_UPLOAD_MATCH_CUE_REMOVED_BUILD_80 } from "../core/matchUploadCue";
import {
  UPLOAD_COUNTRY_PRIVACY_LINE,
  UPLOAD_FINDING_REGION_MESSAGE,
} from "../core/captureCountry";

const here = path.dirname(fileURLToPath(import.meta.url));

test("live idea chips only use catalog topics and feelings", () => {
  const chips = liveIdeaChips();
  assert.ok(chips.length >= 3);
  for (const chip of chips) {
    assert.match(chip.label, /·/);
  }
});

test("Home welcome popup markers are present", () => {
  const popup = readFileSync(path.join(here, "../components/HomeWelcomePopup.tsx"), "utf8");
  const steps = readFileSync(path.join(here, "../components/homeLoopSteps.tsx"), "utf8");
  assert.match(steps, /Capture & upload/);
  assert.match(steps, /Match & send a Ripple/);
  assert.match(steps, /Catch a Wave if they match back/);
  assert.match(popup, /HomeLoopStepsList/);
  assert.match(popup, /Got it/);
  assert.match(popup, /Don&apos;t show again/);
  assert.doesNotMatch(popup, /Someone, somewhere may be having a similar moment/);
  assert.match(steps, /RippleMark/);
  assert.doesNotMatch(popup, /SoftIconDisc/);
  assert.match(steps, /stepNum[\s\S]*fontWeight: "700"/);
  assert.match(steps, /colors\.brandBlue/);
  assert.match(popup, /fill="#F3EFE4"/);
  assert.match(popup, /cardHighlight="transparent"/);
});

test("Home idea chips scroll without a frosted bar", () => {
  const chips = readFileSync(path.join(here, "../components/HomeIdeaChips.tsx"), "utf8");
  assert.doesNotMatch(chips, /Frost/);
});

test("upload privacy and match cue copy", () => {
  assert.equal(UPLOAD_FINDING_REGION_MESSAGE, "Finding your region…");
  assert.equal(
    UPLOAD_COUNTRY_PRIVACY_LINE,
    "Only your country is shown — never your exact location.",
  );
  assert.equal(
    POST_UPLOAD_MATCH_CUE_REMOVED_BUILD_80,
    "Your Ripple is out — now pick a photo to match with",
  );
  const compose = readFileSync(path.join(here, "../components/ComposeRipple.tsx"), "utf8");
  assert.match(compose, /UPLOAD_COUNTRY_PRIVACY_LINE/);
  const match = readFileSync(path.join(here, "../app/match.tsx"), "utf8");
  assert.doesNotMatch(match, /POST_UPLOAD_MATCH_CUE/);
  assert.doesNotMatch(match, /Your Ripple is out — now pick a photo to match with/);
});

test("Today's topic can be cleared on compose", () => {
  const compose = readFileSync(path.join(here, "../components/ComposeRipple.tsx"), "utf8");
  assert.match(compose, /exitTodaysTopicFlow/);
  assert.match(compose, /ClearTopicPill/);
  const heading = readFileSync(path.join(here, "../components/TodaysTopicHeading.tsx"), "utf8");
  assert.match(heading, /ClearTopicPill/);
  const pill = readFileSync(path.join(here, "../components/ClearTopicPill.tsx"), "utf8");
  assert.match(pill, /accessibilityLabel = "Clear today's topic"/);
  assert.match(pill, /radius\.pill/);
  assert.match(pill, /borderWidth: 1/);
});

test("Home warms GPS on focus", () => {
  const home = readFileSync(path.join(here, "../app/(tabs)/home.tsx"), "utf8");
  assert.match(home, /warmLocation\(\)/);
  assert.match(home, /HomeIdeaChips/);
  assert.match(home, /HomeWelcomePopup/);
  assert.match(home, /HOME_CARD_FROST/);
  assert.match(home, /HOME_ACTIONS_CARD_FROST/);
  const brandSpread = home.indexOf("styles.brand");
  const actionsSpread = home.indexOf("styles.actions");
  assert.ok(brandSpread >= 0 && actionsSpread >= 0);
  assert.match(home.slice(brandSpread, brandSpread + 120), /\{\.\.\.HOME_CARD_FROST\}/);
  assert.match(home.slice(actionsSpread, actionsSpread + 120), /\{\.\.\.HOME_ACTIONS_CARD_FROST\}/);
});

test("Home welcome repeats until Don't show again unless paused on Home", () => {
  const home = readFileSync(path.join(here, "../app/(tabs)/home.tsx"), "utf8");
  const popup = readFileSync(path.join(here, "../components/HomeWelcomePopup.tsx"), "utf8");
  assert.match(home, /tryOpenHomeWelcome/);
  assert.match(home, /welcomePausedWhileOnHomeRef/);
  assert.match(home, /NativeAppState\.addEventListener/);
  assert.match(popup, /if \(dontShow\)/);
  assert.match(popup, /markHomeWelcomeDismissedThisSession/);
});