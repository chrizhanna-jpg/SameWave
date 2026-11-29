/**
 * After Upload moment, stay on Ripple confirmation — never Match→/home.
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

test("splash gate is true after upload-style flags", () => {
  assert.equal(
    shouldShowRippleSentWaiting({
      hasTravellingRipple: true,
      postSendWaiting: true,
      rippleOffered: true,
    }),
    true,
  );
});

test("Compose send replaces to /ripple with confirmation chrome still wired", () => {
  const compose = readFileSync(path.join(here, "../components/ComposeRipple.tsx"), "utf8");
  const sendStart = compose.indexOf("const send = async");
  const sendBody = compose.slice(sendStart, sendStart + 1600);
  assert.match(sendBody, /router\.replace\("\/ripple"\)/);
  assert.doesNotMatch(sendBody, /pathname:\s*"\/match"/);
  assert.match(compose, /Your Ripple is out there/);
  assert.match(compose, /Upload a new moment/);
  assert.match(compose, /Send more ripples/);
  assert.match(compose, /travelling\?\.photoId/);
  assert.match(compose, /rippleSentBlurTimer/);
});
