/**
 * After Upload moment, stay on Ripple confirmation — never Match→/home.
 * Two-button splash is the only waiting chrome; Send more ripples → Match.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { shouldShowRippleSentWaiting } from "../core/homeWaiting";

const here = path.dirname(fileURLToPath(import.meta.url));

test("upload arms Ripple-sent waiting flags in AppState", () => {
  const state = readFileSync(path.join(here, "../state/AppState.tsx"), "utf8");
  assert.match(state, /setPostSendRippleOffered\(true\)/);
  assert.match(state, /setPostSendWaiting\(true\)/);
  assert.doesNotMatch(
    state,
    /Upload only — Ripple-sent copy waits until Match offer/,
  );
});

test("splash gate is true after upload-style flags (offered optional)", () => {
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
});

test("Compose send replaces to /ripple and mounts shared two-button splash", () => {
  const compose = readFileSync(path.join(here, "../components/ComposeRipple.tsx"), "utf8");
  const splash = readFileSync(path.join(here, "../components/RippleSentSplash.tsx"), "utf8");
  const sendStart = compose.indexOf("const send = async");
  const sendBody = compose.slice(sendStart, sendStart + 1600);
  assert.match(sendBody, /router\.replace\("\/ripple"\)/);
  assert.doesNotMatch(sendBody, /pathname:\s*"\/match"/);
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
