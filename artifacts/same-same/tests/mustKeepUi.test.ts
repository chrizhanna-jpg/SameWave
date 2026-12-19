/**
 * Fast source guards for must-keep UI — see ../MUST_KEEP_UI.md
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");

function read(rel: string): string {
  return readFileSync(path.join(root, rel), "utf8");
}

test("MUST_KEEP_UI.md documents all five primary surfaces", () => {
  const doc = read("MUST_KEEP_UI.md");
  for (const heading of [
    "## Home",
    "## Ripple",
    "## Waves",
    "## Matching",
    "## Planet",
    "## Account",
  ]) {
    assert.match(doc, new RegExp(heading));
  }
  assert.match(doc, /mustKeepUi\.test\.ts/);
});

test("Home keeps capture actions and welcome chrome", () => {
  const home = read("app/(tabs)/home.tsx");
  assert.match(home, /label="Capture a moment"/);
  assert.match(home, /label="Capture today's topic"/);
  assert.match(home, /HomeIdeaChips/);
  assert.match(home, /HomeWelcomePopup/);
  assert.match(home, /warmLocation\(\)/);
});

test("Ripple: no top topic banner; ClearTopicPill; gated Open settings", () => {
  const compose = read("components/ComposeRipple.tsx");
  assert.doesNotMatch(compose, /TodaysTopicHeading/);
  assert.match(compose, /Send a ripple/);
  assert.match(compose, /ClearTopicPill/);
  assert.match(compose, /photoLocationPermissionBlocksGps/);
  assert.match(compose, /OpenSettingsButton/);
  assert.match(
    compose,
    /problem === UPLOAD_LOCATION_NEEDED_MESSAGE[\s\S]*photoLocationPermissionBlocksGps/,
  );
});

test("Waves empty making-waves copy sets expectations for incoming Ripples", () => {
  const waves = read("app/(tabs)/waves.tsx");
  assert.match(waves, /Currently no Ripples received\. Ripples may arrive in a few days\./);
  assert.match(waves, /When someone matches their moment to one of yours, it lands here\./);
  assert.doesNotMatch(waves, /Nothing to make a wave yet/i);
});

test("Matching keeps offer flow without top topic banner", () => {
  const match = read("app/match.tsx");
  assert.doesNotMatch(match, /TodaysTopicHeading/);
  assert.match(match, /POST_UPLOAD_MATCH_CUE/);
  assert.match(match, /RippleMark/);
});

test("Planet: scope toggle; teal vs gold; no draw-in for others", () => {
  const mapTab = read("app/(tabs)/map.tsx");
  const worldMap = read("components/WorldMap.tsx");
  assert.match(mapTab, /label="My waves"/);
  assert.match(mapTab, /label="All waves"/);
  assert.match(worldMap, /waveMineLine/);
  assert.match(worldMap, /waveOtherLine/);
  assert.match(
    worldMap,
    /draw=\{[\s\S]*line\.ownedByMe[\s\S]*drawingIds\.includes\(line\.waveId\)/,
  );
});

test("Account: signed-in email and styled Open settings for location", () => {
  const account = read("app/account.tsx");
  assert.match(account, /useUser/);
  assert.match(account, /Signed in as/);
  assert.match(account, /OpenSettingsButton/);
  assert.match(account, /PHOTO_LOCATION_FIX_LABEL/);
});

test("Ripple-sent splash and capture omit top TodaysTopicHeading", () => {
  assert.doesNotMatch(read("components/RippleSentSplash.tsx"), /TodaysTopicHeading/);
  assert.doesNotMatch(read("app/capture.tsx"), /TodaysTopicHeading/);
});