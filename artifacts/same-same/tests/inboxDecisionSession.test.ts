import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

import {
  isInboxDecisionRoute,
  resolveStickyInboxOffer,
  shouldSkipMatchCandidateFetch,
  waveIdAfterInboxAccept,
  type InboxOfferSnapshot,
} from "../core/inboxDecisionSession";

const root = path.join(__dirname, "..");

function offer(partial: Partial<InboxOfferSnapshot> & { id: string }): InboxOfferSnapshot {
  return {
    myPhotoId: "mine",
    theirPhotoId: "theirs",
    myUri: null,
    theirUri: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    theirTopic: null,
    theirEmotion: null,
    theirCountryCode: null,
    ...partial,
  };
}

test("sticky inbox keeps the offer after live list drops it (post-accept)", () => {
  const snap = offer({ id: "offer-1", myPhotoId: "wildflowers" });
  assert.equal(
    resolveStickyInboxOffer({
      offerId: "offer-1",
      live: null,
      snapshot: snap,
    })?.myPhotoId,
    "wildflowers",
  );
  assert.equal(isInboxDecisionRoute("offer-1", snap), true);
});

test("sticky inbox clears when the route leaves Make a wave", () => {
  const snap = offer({ id: "offer-1" });
  assert.equal(
    resolveStickyInboxOffer({ offerId: "", live: null, snapshot: snap }),
    null,
  );
  assert.equal(isInboxDecisionRoute("", snap), false);
  assert.equal(
    resolveStickyInboxOffer({
      offerId: "offer-2",
      live: null,
      snapshot: snap,
    }),
    null,
  );
});

test("live offer wins over a stale snapshot", () => {
  const live = offer({ id: "offer-1", myPhotoId: "live-mine" });
  const snap = offer({ id: "offer-1", myPhotoId: "old-mine" });
  assert.equal(
    resolveStickyInboxOffer({ offerId: "offer-1", live, snapshot: snap })
      ?.myPhotoId,
    "live-mine",
  );
});

test("candidate fetch skips on inbox routes and after finish", () => {
  assert.equal(
    shouldSkipMatchCandidateFetch({ offerId: "offer-1", finished: false }),
    true,
  );
  assert.equal(
    shouldSkipMatchCandidateFetch({ offerId: "", finished: true }),
    true,
  );
  assert.equal(
    shouldSkipMatchCandidateFetch({ offerId: "", finished: false }),
    false,
  );
});

test("Offer a Wave always has a Wave id (optimistic offer id fallback)", () => {
  assert.equal(
    waveIdAfterInboxAccept({
      offerId: "offer-abc",
      previewWaveId: null,
      formedWaveId: null,
    }),
    "offer-abc",
  );
  assert.equal(
    waveIdAfterInboxAccept({
      offerId: "offer-abc",
      previewWaveId: "preview-wave",
      formedWaveId: "formed",
    }),
    "preview-wave",
  );
  assert.equal(
    waveIdAfterInboxAccept({
      offerId: "offer-abc",
      previewWaveId: null,
      formedWaveId: "formed-1",
    }),
    "formed-1",
  );
});

test("Match wires sticky inbox so Offer a Wave never opens empty Match", () => {
  const match = readFileSync(path.join(root, "app/match.tsx"), "utf8");
  assert.match(match, /resolveStickyInboxOffer/);
  assert.match(match, /shouldSkipMatchCandidateFetch/);
  assert.match(match, /waveIdAfterInboxAccept/);
  assert.match(match, /finishedRef\.current = true/);
  // Must leave Match for the Wave ceremony — never the empty-deck Done card.
  assert.match(
    match,
    /router\.replace\(\{\s*pathname:\s*"\/wave\/\[id\]"/,
  );
  // Capture→Match path still loads candidates when there is no offerId.
  assert.match(match, /backend\.findCandidates/);
  assert.match(match, /shouldSkipMatchCandidateFetch\(\{[\s\S]*offerId/);
});
