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

test("waiting only right after a send while a Ripple is travelling", () => {
  assert.equal(
    shouldShowHomeWaiting({
      hasTravellingRipple: true,
      postSendWaiting: true,
      sendingAnother: false,
    }),
    true,
  );
});

test("Home never shows Ripple-sent chrome (that lives on the Ripple tab)", () => {
  assert.equal(
    shouldShowHomeWaiting({
      hasTravellingRipple: true,
      postSendWaiting: true,
      sendingAnother: false,
      rippleOffered: true,
    }),
    false,
  );
});

test("Ripple tab shows Ripple-sent waiting after Match offer", () => {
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
    false,
  );
});

test("normal Home when a Ripple is still travelling but post-send was dismissed", () => {
  assert.equal(
    shouldShowHomeWaiting({
      hasTravellingRipple: true,
      postSendWaiting: false,
      sendingAnother: false,
    }),
    false,
  );
});

test("cold start / re-entry with a travelling Ripple shows send buttons", () => {
  assert.equal(
    shouldShowHomeWaiting({
      hasTravellingRipple: true,
      postSendWaiting: false,
      sendingAnother: false,
    }),
    false,
  );
});

test("Send another hides waiting even while post-send is pending", () => {
  assert.equal(
    shouldShowHomeWaiting({
      hasTravellingRipple: true,
      postSendWaiting: true,
      sendingAnother: true,
    }),
    false,
  );
});

test("no travelling Ripple never shows waiting", () => {
  assert.equal(
    shouldShowHomeWaiting({
      hasTravellingRipple: false,
      postSendWaiting: true,
      sendingAnother: false,
    }),
    false,
  );
});

test("photo-only upload uses arrival waiting copy, not Ripple-sent confirmation", () => {
  const copy = homeWaitingCopy({ rippleOffered: false });
  assert.equal(copy.title, "Ripples and Waves arrive in a few days.");
  assert.match(copy.tagline, /shares your moment/);
  assert.equal(copy.caption, null);
  assert.doesNotMatch(copy.title, /out there/i);
});

test("after offering a Ripple, copy is Ripple-sent confirmation", () => {
  const copy = homeWaitingCopy({ rippleOffered: true });
  assert.equal(copy.title, "Your Ripple is out there");
  assert.equal(copy.caption, "Waves usually arrive within a few days.");
});

test("Ripple tab mounts RippleRings for Ripple-sent waiting", () => {
  const compose = readFileSync(path.join(here, "../components/ComposeRipple.tsx"), "utf8");
  assert.match(compose, /shouldShowRippleSentWaiting/);
  assert.match(compose, /<RippleRings\s+size=\{160\}\s*\/>/);
  assert.match(compose, /Your Ripple is out there/);
  assert.match(compose, /Upload a new moment/);
  assert.match(compose, /Send more ripples/);
  assert.doesNotMatch(compose, /label="Send another"/);
  assert.match(compose, /dismissPostSendWaiting/);
});

test("Match lands on Ripple tab after offering a Ripple", () => {
  const match = readFileSync(path.join(here, "../app/match.tsx"), "utf8");
  assert.match(match, /router\.replace\("\/ripple"\)/);
  assert.match(match, /markPostSendRippleOffered/);
  assert.match(match, /Offer = send a Ripple — leave Match for Ripple-tab/);
  // Close after upload/offer must not fall through to /home.
  assert.match(match, /postSendRippleOffered \|\| postSendWaiting/);
  assert.match(match, /Chris's "sends me home" bug/);
  // Offer must leave Match immediately — not advance the deck and hide rings.
  const onMatchStart = match.indexOf("const onMatch = async");
  assert.ok(onMatchStart >= 0);
  const onMatchBody = match.slice(onMatchStart, onMatchStart + 4500);
  const sampleBranch = onMatchBody.indexOf("if (isSample(current.id))");
  const sampleBlock = onMatchBody.slice(sampleBranch, sampleBranch + 500);
  assert.match(sampleBlock, /markPostSendRippleOffered/);
  assert.match(sampleBlock, /router\.replace\("\/ripple"\)/);
  assert.doesNotMatch(sampleBlock, /advance\(current\.id\)/);
  // After a real offer (non-wave), replace to Ripple — do not advance.
  const afterWave = onMatchBody.indexOf('if (result === "wave")');
  assert.ok(afterWave >= 0);
  const afterWaveTail = onMatchBody.slice(afterWave);
  const endOfOnMatch = afterWaveTail.indexOf("\n  };");
  const waitingTail = afterWaveTail.slice(0, endOfOnMatch);
  assert.match(waitingTail, /router\.replace\("\/ripple"\)/);
  assert.doesNotMatch(waitingTail, /advance\(current\.id\)/);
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
