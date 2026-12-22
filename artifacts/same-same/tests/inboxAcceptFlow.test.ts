/**
 * Build 82: Make a wave → Offer a Wave must not flash Waves tab or remount Match.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  beginInboxAcceptFlight,
  BUILD_82_SHIP_MARKER,
  clearInboxAcceptFlight,
  findWaveForInboxRoute,
  isInboxAcceptInFlight,
  shouldSuppressInboxOfferFromSync,
  waveOpenedFromInboxAccept,
} from "../core/inboxAcceptFlow";
import type { Wave } from "../core/types";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");

function wave(id: string, mine: string, theirs: string): Wave {
  return {
    id,
    formedAt: "2026-12-20T12:00:00.000Z",
    startedByMe: false,
    mine: { photoId: mine, uri: null, countryCode: null, takenAt: null, theme: null, emotion: null },
    theirs: {
      photoId: theirs,
      uri: null,
      countryCode: null,
      takenAt: null,
      theme: null,
      emotion: null,
    },
  };
}

test("BUILD_82 ship marker", () => {
  assert.equal(BUILD_82_SHIP_MARKER, "samewave-build-82-clean-wave-accept-flow");
});

test("accept flight suppresses stale offer row and resolves id remap by pair", () => {
  beginInboxAcceptFlight({
    offerId: "offer-abc",
    myPhotoId: "mine-1",
    theirPhotoId: "theirs-1",
  });
  assert.equal(isInboxAcceptInFlight("offer-abc"), true);
  assert.equal(shouldSuppressInboxOfferFromSync("offer-abc"), true);
  assert.equal(shouldSuppressInboxOfferFromSync("other"), false);

  const remapped = [wave("echo-server-id", "mine-1", "theirs-1")];
  assert.equal(findWaveForInboxRoute(remapped, "offer-abc")?.id, "echo-server-id");
  assert.equal(findWaveForInboxRoute(remapped, "offer-abc")?.id, "echo-server-id");

  clearInboxAcceptFlight("offer-abc");
  assert.equal(isInboxAcceptInFlight("offer-abc"), false);
  assert.equal(findWaveForInboxRoute(remapped, "offer-abc"), null);
});

test("inbox-accept ceremony from tab uses empty from; close must not back to Match", () => {
  assert.equal(waveOpenedFromInboxAccept(""), true);
  assert.equal(waveOpenedFromInboxAccept("waves"), false);

  const match = readFileSync(path.join(root, "app/match.tsx"), "utf8");
  const waveSrc = readFileSync(path.join(root, "app/wave/[id].tsx"), "utf8");
  const app = readFileSync(path.join(root, "state/AppState.tsx"), "utf8");

  assert.match(match, /beginInboxAcceptFlight/);
  assert.match(match, /isInboxAcceptInFlight\(offerId\)/);
  assert.doesNotMatch(
    match.slice(match.indexOf("if (inboxDecision && offerId)"), match.indexOf("Sample fixtures")),
    /await syncNow\(\{ force: true \}\)[\s\S]*?router\.replace\(\{\s*pathname:\s*"\/wave\/\[id\]"/,
  );
  assert.match(match, /router\.replace\(\{\s*pathname:\s*"\/wave\/\[id\]"/);
  assert.match(waveSrc, /findWaveForInboxRoute/);
  assert.match(waveSrc, /waveOpenedFromInboxAccept\(fromTab\)/);
  assert.match(waveSrc, /clearInboxAcceptFlight/);
  assert.match(app, /shouldSuppressInboxOfferFromSync/);
});