/**
 * Ripples-received top must never paint the last camera capture.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  inboxListTopUri,
  isSafeInboxNetworkUri,
  resolveInboxTopPhoto,
} from "../core/inboxTopPhoto";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");

const ripples = [
  { photoId: "old-mine", localUri: "file:///old-mine.jpg" },
  { photoId: "last-camera", localUri: "file:///last-camera.jpg" },
];

test("resolveInboxTopPhoto never falls back to latest capture while offer hydrates", () => {
  const awaiting = resolveInboxTopPhoto({
    offerId: "offer-1",
    offer: null,
    routePhotoId: "old-mine",
    ripples,
  });
  assert.equal(awaiting.photoId, "old-mine");
  assert.equal(awaiting.uri, "file:///old-mine.jpg");
  assert.equal(awaiting.detail, "owned-local");
  assert.notEqual(awaiting.uri, "file:///last-camera.jpg");
});

test("resolveInboxTopPhoto withholds when offerId set but no photo id yet", () => {
  const withheld = resolveInboxTopPhoto({
    offerId: "offer-1",
    offer: null,
    routePhotoId: null,
    ripples,
  });
  assert.equal(withheld.withhold, true);
  assert.equal(withheld.uri, null);
  assert.equal(withheld.photoId, null);
});

test("resolveInboxTopPhoto uses offer network uri when no owned local", () => {
  const resolved = resolveInboxTopPhoto({
    offerId: "offer-2",
    offer: {
      id: "offer-2",
      myPhotoId: "server-mine",
      myUri: "https://cdn.example/mine.jpg",
    },
    routePhotoId: "server-mine",
    ripples,
  });
  assert.equal(resolved.uri, "https://cdn.example/mine.jpg");
  assert.equal(resolved.detail, "offer-network");
});

test("inboxListTopUri rejects local camera file://", () => {
  assert.equal(inboxListTopUri({ myPhotoId: "x", myUri: "file:///last-camera.jpg" }), null);
  assert.equal(inboxListTopUri({ myPhotoId: "x", myUri: "https://cdn/x.jpg" }), "https://cdn/x.jpg");
  assert.equal(isSafeInboxNetworkUri("file:///x"), false);
});

test("Match prefers route photoId over ripples[0] when offerId is set", () => {
  const match = readFileSync(path.join(root, "app/match.tsx"), "utf8");
  assert.match(match, /resolveInboxTopPhoto/);
  assert.match(match, /offerId \? null : ripples\[0\]/);
  assert.match(match, /inboxOffer\?\.myPhotoId \?\? \(typeof photoId === "string"/);
  // Inbox branch must not prefer ripple?.photoId before route photoId.
  assert.match(
    match,
    /const myPhotoId = offerId\s*\n\s*\? \(inboxOffer\?\.myPhotoId/,
  );
});

test("Make a wave list never passes local capture uri to top thumb", () => {
  const waves = readFileSync(path.join(root, "app/(tabs)/waves.tsx"), "utf8");
  assert.match(waves, /inboxListTopUri/);
  assert.match(waves, /holdTopUntilLoad/);
  assert.match(waves, /waves\.makeAWave\.top/);
});

test("received ripple top never renders a foreign local camera uri (regression)", () => {
  // Simulate the old bug: latest ripple localUri leaking in before offer loads.
  const latest = ripples[1]!;
  const wrong = resolveInboxTopPhoto({
    offerId: "offer-9",
    offer: null,
    routePhotoId: "old-mine",
    ripples,
  });
  assert.notEqual(wrong.uri, latest.localUri);
  assert.equal(wrong.uri, "file:///old-mine.jpg");
});
