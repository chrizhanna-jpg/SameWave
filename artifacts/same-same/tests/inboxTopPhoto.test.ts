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
import { viewerPhotoIds } from "../core/waves";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");

const ripples = [
  { photoId: "old-mine", localUri: "file:///old-mine.jpg" },
  { photoId: "last-camera", localUri: "file:///last-camera.jpg" },
];
const ownPhotoIds = viewerPhotoIds(ripples);

test("resolveInboxTopPhoto never falls back to latest capture while offer hydrates", () => {
  const awaiting = resolveInboxTopPhoto({
    offerId: "offer-1",
    offer: null,
    routePhotoId: "old-mine",
    ripples,
    ownPhotoIds,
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
    ownPhotoIds,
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
      theirPhotoId: "server-theirs",
      myUri: "https://cdn.example/mine.jpg",
    },
    routePhotoId: "server-mine",
    ripples,
    ownPhotoIds,
  });
  assert.equal(resolved.uri, "https://cdn.example/mine.jpg");
  assert.equal(resolved.detail, "offer-network");
});

test("resolveInboxTopPhoto orients swapped server columns to viewer top id", () => {
  const resolved = resolveInboxTopPhoto({
    offerId: "offer-3",
    offer: {
      id: "offer-3",
      myPhotoId: "other-photo",
      theirPhotoId: "old-mine",
      myUri: "https://cdn.example/other.jpg",
      theirUri: "https://cdn.example/mine.jpg",
    },
    routePhotoId: null,
    ripples,
    ownPhotoIds,
  });
  assert.equal(resolved.photoId, "old-mine");
  assert.equal(resolved.uri, "file:///old-mine.jpg");
  assert.equal(resolved.detail, "owned-local");
});

test("inboxListTopUri rejects local camera file:// and orients viewer uri", () => {
  assert.equal(
    inboxListTopUri(
      {
        id: "o1",
        myPhotoId: "x",
        theirPhotoId: "old-mine",
        myUri: "file:///last-camera.jpg",
        theirUri: "https://cdn/mine.jpg",
      },
      ownPhotoIds,
    ),
    "https://cdn/mine.jpg",
  );
  assert.equal(
    inboxListTopUri(
      { id: "o2", myPhotoId: "x", theirPhotoId: "y", myUri: "https://cdn/x.jpg" },
      new Set(),
    ),
    "https://cdn/x.jpg",
  );
  assert.equal(isSafeInboxNetworkUri("file:///x"), false);
});

test("Match prefers route photoId over ripples[0] when offerId is set", () => {
  const match = readFileSync(path.join(root, "app/match.tsx"), "utf8");
  assert.match(match, /resolveInboxTopPhoto/);
  assert.match(match, /orientOfferForViewer/);
  assert.match(match, /inboxOfferForUi/);
  assert.match(match, /offerId \? null : ripples\[0\]/);
  assert.match(match, /inboxOfferForUi\?\.myPhotoId/);
});

test("Make a wave list never passes local capture uri to top thumb", () => {
  const waves = readFileSync(path.join(root, "app/(tabs)/waves.tsx"), "utf8");
  assert.match(waves, /inboxListTopUri/);
  assert.match(waves, /stackOrientedInboxPair/);
  assert.match(waves, /holdTopUntilLoad/);
  assert.match(waves, /waves\.makeAWave\.top/);
});

test("received ripple top never renders a foreign local camera uri (regression)", () => {
  const latest = ripples[1]!;
  const wrong = resolveInboxTopPhoto({
    offerId: "offer-9",
    offer: null,
    routePhotoId: "old-mine",
    ripples,
    ownPhotoIds,
  });
  assert.notEqual(wrong.uri, latest.localUri);
  assert.equal(wrong.uri, "file:///old-mine.jpg");
});