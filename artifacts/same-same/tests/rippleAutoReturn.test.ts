/**
 * Build 90: a Ripple (not a Wave) confirms for 2.5s, then Matching or Home.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  BUILD_90_RIPPLE_AUTO_RETURN_MARKER,
  RIPPLE_SENT_CONFIRM_MS,
  RIPPLE_SENT_CONFIRM_TITLE,
  applyRippleConfirmTimeout,
  createRippleConfirmController,
  destinationAfterRippleConfirm,
  planAfterRippleOffer,
  type Clock,
  type RippleOfferResult,
} from "../core/rippleAutoReturn";

const here = path.dirname(fileURLToPath(import.meta.url));

type Scheduled = { at: number; fn: () => void; id: number };

function fakeClock(): Clock & { advance: (ms: number) => void } {
  let now = 0;
  let nextId = 1;
  const pending: Scheduled[] = [];
  return {
    setTimeout(fn, ms) {
      const id = nextId++;
      pending.push({ at: now + ms, fn, id });
      return id;
    },
    clearTimeout(id) {
      const index = pending.findIndex((item) => item.id === id);
      if (index >= 0) pending.splice(index, 1);
    },
    advance(ms) {
      now += ms;
      const due = pending
        .filter((item) => item.at <= now)
        .sort((a, b) => a.at - b.at || a.id - b.id);
      for (const item of due) {
        const index = pending.indexOf(item);
        if (index < 0) continue;
        pending.splice(index, 1);
        item.fn();
      }
    },
  };
}

function runRippleSent(input: {
  result: RippleOfferResult;
  deckLength: number;
  index: number;
  action?: "wait" | "home" | "unmount";
  homeAtMs?: number;
  elapsedMs: number;
}): string[] {
  const clock = fakeClock();
  const events: string[] = [];
  const plan = planAfterRippleOffer(input.result);
  if (plan.kind === "wave") {
    events.push("wave");
    clock.advance(input.elapsedMs);
    return events;
  }
  assert.equal(plan.delayMs, RIPPLE_SENT_CONFIRM_MS);
  assert.equal(plan.title, RIPPLE_SENT_CONFIRM_TITLE);
  const ctrl = createRippleConfirmController(clock, plan.delayMs);
  ctrl.arm(() => {
    const next = applyRippleConfirmTimeout({
      cancelled: false,
      deckLength: input.deckLength,
      index: input.index,
    });
    events.push(next.navigate === "matching" ? `matching:${next.nextIndex}` : next.navigate);
  });
  if (input.action === "home") {
    clock.advance(input.homeAtMs ?? 0);
    const accepted = ctrl.dismiss(() => {
      events.push("home");
    });
    assert.equal(accepted, true);
    assert.equal(ctrl.pending(), false);
  } else if (input.action === "unmount") {
    ctrl.cancel();
    assert.equal(ctrl.pending(), false);
  }
  const already = input.action === "home" ? (input.homeAtMs ?? 0) : 0;
  clock.advance(Math.max(0, input.elapsedMs - already));
  return events;
}

test("Build 90 marker and 2.5s confirmation copy", () => {
  assert.equal(BUILD_90_RIPPLE_AUTO_RETURN_MARKER, "samewave-build-90-ripple-auto-return");
  assert.equal(RIPPLE_SENT_CONFIRM_MS, 2500);
  assert.equal(RIPPLE_SENT_CONFIRM_TITLE, "Your Ripple is out there");
  const confirm = planAfterRippleOffer("waiting");
  assert.equal(confirm.kind, "confirm");
  if (confirm.kind === "confirm") assert.equal(confirm.homeLabel, "Home");
});

test("sending a Ripple auto-returns to the next Matching candidate after 2.5s", () => {
  assert.deepEqual(destinationAfterRippleConfirm({ deckLength: 4, index: 1 }), {
    destination: "matching",
    nextIndex: 2,
  });
  const early = runRippleSent({
    result: "waiting",
    deckLength: 4,
    index: 1,
    elapsedMs: 2499,
  });
  assert.deepEqual(early, []);
  const arrived = runRippleSent({
    result: "waiting",
    deckLength: 4,
    index: 1,
    elapsedMs: 2500,
  });
  assert.deepEqual(arrived, ["matching:2"]);
  const held = runRippleSent({
    result: "waiting",
    deckLength: 4,
    index: 1,
    elapsedMs: 8000,
  });
  assert.deepEqual(held, ["matching:2"]);
});

test("Home cancels the timer and does not bounce back to Matching", () => {
  const events = runRippleSent({
    result: "waiting",
    deckLength: 4,
    index: 0,
    action: "home",
    homeAtMs: 400,
    elapsedMs: 10000,
  });
  assert.deepEqual(events, ["home"]);
  assert.equal(applyRippleConfirmTimeout({
    cancelled: true,
    deckLength: 4,
    index: 0,
  }).navigate, "none");

  const clock = fakeClock();
  const ctrl = createRippleConfirmController(clock);
  let fires = 0;
  ctrl.arm(() => {
    fires += 1;
  });
  clock.advance(RIPPLE_SENT_CONFIRM_MS);
  assert.equal(fires, 1);
  const late = ctrl.dismiss(() => {
    fires += 10;
  });
  assert.equal(late, false);
  assert.equal(fires, 1);
  clock.advance(5000);
  assert.equal(fires, 1);
});

test("no candidates left routes Home instead of an empty Matching screen", () => {
  assert.deepEqual(destinationAfterRippleConfirm({ deckLength: 1, index: 0 }), {
    destination: "home",
  });
  assert.deepEqual(destinationAfterRippleConfirm({ deckLength: 0, index: 0 }), {
    destination: "home",
  });
  assert.deepEqual(destinationAfterRippleConfirm({ deckLength: 3, index: 2 }), {
    destination: "home",
  });
  assert.deepEqual(
    runRippleSent({ result: "waiting", deckLength: 1, index: 0, elapsedMs: 2500 }),
    ["home"],
  );
  assert.deepEqual(
    runRippleSent({ result: "skipped", deckLength: 0, index: 0, elapsedMs: 2500 }),
    ["home"],
  );
});

test("Wave celebration is not the Ripple confirmation timer", () => {
  assert.deepEqual(planAfterRippleOffer("wave"), { kind: "wave" });
  assert.deepEqual(
    runRippleSent({ result: "wave", deckLength: 5, index: 0, elapsedMs: 5000 }),
    ["wave"],
  );
});

test("unmount clears the pending return", () => {
  assert.deepEqual(
    runRippleSent({
      result: "waiting",
      deckLength: 3,
      index: 0,
      action: "unmount",
      elapsedMs: 4000,
    }),
    [],
  );
});

test("Match wires the confirmation without reloading the deck and leaves Wave alone", () => {
  const match = readFileSync(path.join(here, "../app/match.tsx"), "utf8");
  const splash = readFileSync(path.join(here, "../components/RippleSentSplash.tsx"), "utf8");
  assert.match(match, /BUILD_90_RIPPLE_AUTO_RETURN_MARKER/);
  assert.match(match, /samewave-build-90-ripple-auto-return/);
  assert.match(match, /RIPPLE_SENT_CONFIRM_MS/);
  assert.match(match, /showRippleSentConfirm/);
  assert.match(match, /onRippleConfirmHome/);
  assert.match(match, /createRippleConfirmController/);
  assert.match(splash, /Your Ripple is out there/);
  assert.match(splash, /RIPPLE_SENT_HOME_LABEL/);
  assert.match(splash, /label=\{RIPPLE_SENT_HOME_LABEL\}/);

  const showStart = match.indexOf("const showRippleSentConfirm");
  const showEnd = match.indexOf("const onMatch = async");
  assert.ok(showStart >= 0 && showEnd > showStart);
  const showBody = match.slice(showStart, showEnd);
  assert.match(showBody, /applyRippleConfirmTimeout/);
  assert.match(showBody, /beginPassHoldRef/);
  assert.match(showBody, /setIndex\(plan\.nextIndex\)/);
  assert.match(showBody, /goHomeRef\.current\(\)/);
  assert.doesNotMatch(showBody, /loadInitial/);
  assert.doesNotMatch(showBody, /setLoad\("loading"\)/);
  assert.doesNotMatch(showBody, /pathname:\s*"\/match"/);

  const homeStart = match.indexOf("const onRippleConfirmHome");
  const homeBody = match.slice(homeStart, homeStart + 400);
  assert.match(homeBody, /\.dismiss\(/);
  assert.match(match, /router\.replace\("\/home"\)/);

  const onMatchStart = match.indexOf("const onMatch = async");
  const onMatchBody = match.slice(onMatchStart);
  const waveAt = onMatchBody.indexOf('if (result === "wave")');
  assert.ok(waveAt >= 0);
  const afterWave = onMatchBody.slice(waveAt);
  const confirmAt = afterWave.indexOf("showRippleSentConfirm");
  assert.ok(confirmAt > 0);
  const waveBlock = afterWave.slice(0, confirmAt);
  assert.match(waveBlock, /pathname:\s*"\/wave\/\[id\]"/);
  assert.doesNotMatch(waveBlock, /showRippleSentConfirm/);
  const sampleAt = onMatchBody.indexOf("if (isSample(current.id))");
  const sampleBlock = onMatchBody.slice(sampleAt, sampleAt + 500);
  assert.match(sampleBlock, /showRippleSentConfirm/);
  assert.doesNotMatch(sampleBlock, /router\.replace\("\/ripple"\)/);
  assert.match(match, /rippleConfirmCtrl\.current\?\.cancel\(\)/);
});
