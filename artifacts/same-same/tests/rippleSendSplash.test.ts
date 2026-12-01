/**
 * Upload → Match first; splash after Offer a Ripple on Match.
 * Two-button splash is the only waiting chrome; Send more ripples → Match.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { shouldShowRippleSentWaiting } from "../core/homeWaiting";

const here = path.dirname(fileURLToPath(import.meta.url));

test("upload does not arm splash flags; Match offer does", () => {
  const state = readFileSync(path.join(here, "../state/AppState.tsx"), "utf8");
  // sendRipple body must not arm waiting — that was skipping Match.
  const sendStart = state.indexOf("const sendRipple = useCallback");
  assert.ok(sendStart >= 0);
  const sendEnd = state.indexOf("const markPostSendRippleOffered", sendStart);
  const sendBody = state.slice(sendStart, sendEnd);
  assert.doesNotMatch(sendBody, /setPostSendWaiting\(true\)/);
  assert.doesNotMatch(sendBody, /setPostSendRippleOffered\(true\)/);
  assert.match(sendBody, /setSentThisSession\(true\)/);
  // Offer arms both so returning to /ripple shows the splash (Bug 2).
  const markStart = state.indexOf("const markPostSendRippleOffered = useCallback");
  const markBody = state.slice(markStart, markStart + 280);
  assert.match(markBody, /setPostSendRippleOffered\(true\)/);
  assert.match(markBody, /setPostSendWaiting\(true\)/);
});

test("splash gate needs travelling + postSendWaiting", () => {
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

test("Compose send replaces to Match with photoId (not Ripple splash)", () => {
  const compose = readFileSync(path.join(here, "../components/ComposeRipple.tsx"), "utf8");
  const splash = readFileSync(path.join(here, "../components/RippleSentSplash.tsx"), "utf8");
  const sendStart = compose.indexOf("const send = async");
  const sendBody = compose.slice(sendStart, sendStart + 1800);
  assert.match(sendBody, /pathname:\s*"\/match"/);
  assert.match(sendBody, /photoId:\s*uploaded\.photoId/);
  assert.doesNotMatch(sendBody, /router\.replace\("\/ripple"\)/);
  assert.match(compose, /<RippleSentSplash/);
  assert.match(compose, /openMatchForMoreRipples/);
  assert.match(compose, /rippleSentBlurTimer/);
  assert.match(splash, /Your Ripple is out there/);
  assert.match(splash, /Upload a new moment/);
  assert.match(splash, /Send more ripples/);
});

test("Send more ripples always routes to Match", () => {
  const compose = readFileSync(path.join(here, "../components/ComposeRipple.tsx"), "utf8");
  const openStart = compose.indexOf("const openMatchForMoreRipples");
  assert.ok(openStart >= 0);
  const openEnd = compose.indexOf("};", openStart);
  const openBody = compose.slice(openStart, openEnd + 2);
  assert.match(openBody, /dismissPostSendWaiting/);
  assert.match(openBody, /router\.replace\(\{\s*pathname:\s*"\/match"/);
  // Fallback when photoId is missing — still opens Match (never silent dismiss).
  assert.match(openBody, /router\.replace\("\/match"\)/);
});
