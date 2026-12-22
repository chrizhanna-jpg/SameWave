import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  homeWaitingCopy,
  shouldShowHomeWaiting,
  shouldShowRippleSentWaiting,
} from "../core/homeWaiting";

const here = path.dirname(fileURLToPath(import.meta.url));

test("Home never shows post-send waiting (two-button splash lives on Ripple)", () => {
  assert.equal(
    shouldShowHomeWaiting({
      hasTravellingRipple: true,
      postSendWaiting: true,
      sendingAnother: false,
    }),
    false,
  );
  assert.equal(
    shouldShowHomeWaiting({
      hasTravellingRipple: true,
      postSendWaiting: true,
      sendingAnother: false,
      rippleOffered: true,
    }),
    false,
  );
  assert.equal(
    shouldShowHomeWaiting({
      hasTravellingRipple: true,
      postSendWaiting: true,
      sendingAnother: true,
    }),
    false,
  );
  assert.equal(
    shouldShowHomeWaiting({
      hasTravellingRipple: false,
      postSendWaiting: true,
      sendingAnother: false,
    }),
    false,
  );
});

test("Ripple splash after upload or Match offer (offered flag optional)", () => {
  assert.equal(
    shouldShowRippleSentWaiting({
      hasTravellingRipple: true,
      postSendWaiting: true,
      rippleOffered: true,
    }),
    true,
  );
  assert.equal(
    shouldShowRippleSentWaiting({
      hasTravellingRipple: true,
      postSendWaiting: true,
      rippleOffered: false,
    }),
    true,
  );
  assert.equal(
    shouldShowRippleSentWaiting({
      hasTravellingRipple: true,
      postSendWaiting: false,
      rippleOffered: true,
    }),
    false,
  );
  assert.equal(
    shouldShowRippleSentWaiting({
      hasTravellingRipple: false,
      postSendWaiting: true,
    }),
    false,
  );
});

test("waiting copy is always the two-button Ripple-sent confirmation", () => {
  const beforeOffer = homeWaitingCopy({ rippleOffered: false });
  const afterOffer = homeWaitingCopy({ rippleOffered: true });
  assert.equal(beforeOffer.title, "Your Ripple is out there");
  assert.equal(afterOffer.title, "Your Ripple is out there");
  assert.equal(beforeOffer.caption, "Waves usually arrive within a few days.");
  assert.equal(afterOffer.caption, "Waves usually arrive within a few days.");
  assert.doesNotMatch(beforeOffer.title, /few days/i);
});

test("Ripple tab mounts shared two-button splash", () => {
  const compose = readFileSync(path.join(here, "../components/ComposeRipple.tsx"), "utf8");
  const splash = readFileSync(path.join(here, "../components/RippleSentSplash.tsx"), "utf8");
  assert.match(compose, /shouldShowRippleSentWaiting/);
  assert.match(compose, /<RippleSentSplash/);
  assert.match(compose, /openMatchForMoreRipples/);
  assert.match(compose, /router\.replace\(\{\s*pathname:\s*"\/match"/);
  assert.match(compose, /router\.replace\("\/match"\)/);
  assert.doesNotMatch(compose, /label="Send another"/);
  assert.match(compose, /dismissPostSendWaiting/);
  assert.match(splash, /<RippleRings\s+size=\{160\}\s*\/>/);
  assert.match(splash, /Your Ripple is out there/);
  assert.match(splash, /Upload a new moment/);
  assert.match(splash, /Send more ripples/);
});

test("Home has no one-button waiting; redirects waiting to Ripple", () => {
  const home = readFileSync(path.join(here, "../app/(tabs)/home.tsx"), "utf8");
  assert.doesNotMatch(home, /label="Send another"/);
  assert.doesNotMatch(home, /Ripples and Waves arrive/);
  assert.doesNotMatch(home, /shouldShowHomeWaiting/);
  assert.doesNotMatch(home, /RippleRings/);
  assert.match(home, /router\.replace\("\/ripple"\)/);
  assert.match(home, /postSendWaiting/);
});

test("Match confirms a sent Ripple on the deck; close never dumps to Home after upload", () => {
  const match = readFileSync(path.join(here, "../app/match.tsx"), "utf8");
  assert.match(match, /router\.replace\("\/ripple"\)/);
  assert.match(match, /markPostSendRippleOffered/);
  assert.match(match, /showRippleSentConfirm/);
  assert.match(match, /RIPPLE_SENT_CONFIRM_MS/);
  // Close after upload/offer must not fall through to /home.
  assert.match(match, /preferRippleOverHome/);
  assert.match(match, /sentThisSession/);
  assert.match(match, /Chris's "sends me home" bug/);
  const onMatchStart = match.indexOf("const onMatch = async");
  assert.ok(onMatchStart >= 0);
  const onMatchBody = match.slice(onMatchStart);
  const sampleBranch = onMatchBody.indexOf("if (isSample(current.id))");
  assert.ok(sampleBranch >= 0);
  const sampleBlock = onMatchBody.slice(sampleBranch, sampleBranch + 500);
  assert.match(sampleBlock, /showRippleSentConfirm/);
  assert.doesNotMatch(sampleBlock, /router\.replace\("\/ripple"\)/);
  assert.doesNotMatch(sampleBlock, /advance\(current\.id\)/);
  const afterWave = onMatchBody.indexOf('if (result === "wave")');
  assert.ok(afterWave >= 0, "wave result branch must follow inbox accept block");
  const afterWaveTail = onMatchBody.slice(afterWave);
  const confirmAt = afterWaveTail.indexOf("showRippleSentConfirm");
  assert.ok(confirmAt >= 0);
  const waveBlock = afterWaveTail.slice(0, confirmAt);
  assert.match(waveBlock, /pathname:\s*"\/wave\/\[id\]"/);
  assert.doesNotMatch(waveBlock, /showRippleSentConfirm/);
  const endOfOnMatch = afterWaveTail.indexOf("\n  };");
  const nonWave = afterWaveTail.slice(confirmAt, endOfOnMatch);
  assert.match(nonWave, /showRippleSentConfirm/);
  assert.doesNotMatch(nonWave, /setLoad\("loading"\)/);
  assert.doesNotMatch(nonWave, /loadInitial\(/);
});

test("tabs backBehavior keeps Ripple splash from snapping to Home", () => {
  const tabs = readFileSync(path.join(here, "../app/(tabs)/_layout.tsx"), "utf8");
  assert.match(tabs, /backBehavior="initialRoute"/);
  assert.match(tabs, /anchor:\s*"home"/);
});

test("Home blur preserves Ripple-sent waiting flags", () => {
  const home = readFileSync(path.join(here, "../app/(tabs)/home.tsx"), "utf8");
  assert.match(home, /dismissHomePhotoWaiting/);
  assert.doesNotMatch(
    home,
    /dismissTimer\.current = setTimeout\(\(\) => \{\s*dismissPostSendWaiting\(\)/,
  );
  const state = readFileSync(path.join(here, "../state/AppState.tsx"), "utf8");
  assert.match(state, /dismissHomePhotoWaiting/);
  assert.match(state, /never wipe Ripple-sent|keep Ripple-sent/);
});
