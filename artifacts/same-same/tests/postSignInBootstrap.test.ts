import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  POST_SIGNIN_SLOW_HINT_DELAY_MS,
  POST_SIGNIN_SLOW_HINT_MESSAGE,
  postSignInBootstrapPending,
  postSignInBootstrapRetryDelayMs,
} from "../core/postSignInBootstrap";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

test("postSignInBootstrapPending stays true until boot idle and profile ready", () => {
  assert.equal(
    postSignInBootstrapPending({
      signedIn: true,
      ready: false,
      country: "checking",
      boot: "loading",
    }),
    true,
  );
  assert.equal(
    postSignInBootstrapPending({
      signedIn: true,
      ready: true,
      country: "checking",
      boot: "idle",
    }),
    true,
  );
  assert.equal(
    postSignInBootstrapPending({
      signedIn: true,
      ready: true,
      country: "known",
      boot: "failed",
    }),
    true,
  );
  assert.equal(
    postSignInBootstrapPending({
      signedIn: true,
      ready: true,
      country: "known",
      boot: "idle",
    }),
    false,
  );
  assert.equal(
    postSignInBootstrapPending({
      signedIn: false,
      ready: false,
      country: "checking",
      boot: "loading",
    }),
    false,
  );
});

test("postSignInBootstrapRetryDelayMs grows with bounded backoff", () => {
  assert.equal(postSignInBootstrapRetryDelayMs(0), 2_000);
  assert.equal(postSignInBootstrapRetryDelayMs(1), 4_000);
  assert.equal(postSignInBootstrapRetryDelayMs(10), 30_000);
});

test("slow hint appears only after eight seconds with a single friendly line", () => {
  assert.equal(POST_SIGNIN_SLOW_HINT_DELAY_MS, 8_000);
  assert.equal(POST_SIGNIN_SLOW_HINT_MESSAGE, "Taking a little longer than usual…");

  const waiting = readFileSync(
    path.join(root, "components/PostSignInWaitingScreen.tsx"),
    "utf8",
  );
  assert.match(waiting, /POST_SIGNIN_SLOW_HINT_DELAY_MS/);
  assert.match(waiting, /POST_SIGNIN_SLOW_HINT_MESSAGE/);
  assert.match(waiting, /Animated\.timing/);
  assert.doesNotMatch(waiting, /from "@\/components\/Waiting"/);
});

test("post-sign-in bootstrap overlay uses branded waiting screen only", () => {
  const overlay = readFileSync(
    path.join(root, "components/PostSignInBootstrapOverlay.tsx"),
    "utf8",
  );
  assert.match(overlay, /PostSignInWaitingScreen/);
  assert.doesNotMatch(overlay, /from "@\/components\/Waiting"/);

  const layout = readFileSync(path.join(root, "app/_layout.tsx"), "utf8");
  assert.match(layout, /PostSignInBootstrapOverlay/);

  const gate = readFileSync(path.join(root, "components/GateRedirect.tsx"), "utf8");
  assert.match(gate, /postSignInBootstrapPending/);
  assert.match(gate, /router\.replace\(pin\)/);

  const stuck = readFileSync(path.join(root, "components/GateStuckOverlay.tsx"), "utf8");
  assert.match(stuck, /!bootstrapPending/);
});

test("starting route keeps linen background without status copy", () => {
  const starting = readFileSync(path.join(root, "app/starting.tsx"), "utf8");
  assert.match(starting, /colors\.background/);
  assert.doesNotMatch(starting, /Waiting/);
  assert.doesNotMatch(starting, /message=/);
});