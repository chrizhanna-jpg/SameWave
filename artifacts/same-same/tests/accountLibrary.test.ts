import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  buildAccountRippleOffers,
  buildAccountSentRipples,
  buildUploadMomentRows,
  isUploadOnlyPastMoment,
} from "../core/accountLists";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");

test("upload-only Past moments exclude echo-attached rows", () => {
  assert.equal(
    isUploadOnlyPastMoment({
      id: "p1",
      createdAt: "",
      theme: null,
      tags: [],
      subjects: [],
      emotion: null,
      musicGenre: null,
      expiresAt: null,
      expired: false,
      echoAttached: false,
      waveId: null,
    }),
    true,
  );
  assert.equal(
    isUploadOnlyPastMoment({
      id: "p2",
      createdAt: "",
      theme: null,
      tags: [],
      subjects: [],
      emotion: null,
      musicGenre: null,
      expiresAt: null,
      expired: false,
      echoAttached: true,
      waveId: null,
    }),
    false,
  );
});

test("account ripples exclude caught pairs", () => {
  const offers = buildAccountRippleOffers(
    [
      {
        id: "o1",
        myPhotoId: "mine",
        theirPhotoId: "their",
        createdAt: "2026-01-01T00:00:00.000Z",
      },
    ],
    [
      {
        id: "w1",
        formedAt: "2026-01-01T00:00:00.000Z",
        mine: { photoId: "mine", uri: null, countryCode: "GB", takenAt: null },
        theirs: { photoId: "their", uri: null, countryCode: "DE", takenAt: null },
      },
    ],
  );
  assert.equal(offers.length, 0);
});

test("account sent Ripples exclude pairs that became Waves", () => {
  const rows = buildAccountSentRipples(
    [
      {
        id: "s1",
        myPhotoId: "mine",
        theirPhotoId: "their",
        sentAt: "2026-01-02T00:00:00.000Z",
      },
      {
        id: "s2",
        myPhotoId: "a",
        theirPhotoId: "b",
        sentAt: "2026-01-01T00:00:00.000Z",
      },
    ],
    [
      {
        id: "w1",
        formedAt: "2026-01-03T00:00:00.000Z",
        mine: { photoId: "mine", uri: null, countryCode: "GB", takenAt: null },
        theirs: { photoId: "their", uri: null, countryCode: "DE", takenAt: null },
      },
    ],
  );
  assert.deepEqual(rows.map((r) => r.id), ["s2"]);
});

test("Account menu routes to sub-screens", () => {
  const account = readFileSync(path.join(root, "app/account.tsx"), "utf8");
  const past = readFileSync(path.join(root, "app/account-past-moments.tsx"), "utf8");
  const sent = readFileSync(path.join(root, "app/account-your-ripples.tsx"), "utf8");
  assert.match(account, /account-past-moments/);
  assert.match(account, /account-your-ripples/);
  assert.match(account, /account-your-waves/);
  assert.match(account, /Ripples you sent/);
  assert.doesNotMatch(account, /pairList/);
  assert.match(sent, /buildAccountSentRipples/);
  assert.match(sent, /listSentRipples|sentRipples/);
  assert.match(sent, /Waiting for the other person/);
  assert.doesNotMatch(sent, /buildAccountRippleOffers/);
  assert.match(past, /Remove upload/);
  assert.match(past, /removeUpload/);
});

test("buildUploadMomentRows keeps upload-only server rows", () => {
  const rows = buildUploadMomentRows({
    pastMoments: [
      {
        id: "up",
        createdAt: "2026-01-01T00:00:00.000Z",
        theme: null,
        tags: [],
        subjects: [],
        emotion: null,
        musicGenre: null,
        expiresAt: null,
        expired: false,
        echoAttached: false,
        waveId: null,
      },
      {
        id: "ripple",
        createdAt: "2026-01-01T00:00:00.000Z",
        theme: null,
        tags: [],
        subjects: [],
        emotion: null,
        musicGenre: null,
        expiresAt: null,
        expired: false,
        echoAttached: true,
        waveId: null,
      },
    ],
    pastMomentsError: false,
    history: [],
    waves: [],
    offers: [],
    pendingOfferPhotoIds: new Set(),
  });
  assert.deepEqual(rows.map((r) => r.photoId), ["up"]);
});