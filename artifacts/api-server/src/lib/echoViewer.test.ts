import assert from "node:assert/strict";
import { test } from "node:test";

import {
  pairPhotoIdsForUser,
  pairPhotoOwners,
  startedByMeFromVoteRows,
  viewerOwnsLowPhoto,
} from "./echoViewer";

const INITIATOR = "user-initiator";
const RESPONDER = "user-responder";
const T0 = "2026-12-01T10:00:00.000Z";
const T1 = "2026-12-01T11:00:00.000Z";

test("inbox-accept Wave with only the initiator vote: initiator startedByMe true", () => {
  assert.equal(
    startedByMeFromVoteRows(
      { mySameVoteAt: T0, theirSameVoteAt: null },
      INITIATOR,
      INITIATOR,
    ),
    true,
  );
});

test("inbox-accept Wave with only the initiator vote: responder startedByMe false", () => {
  assert.equal(
    startedByMeFromVoteRows(
      { mySameVoteAt: null, theirSameVoteAt: T0 },
      RESPONDER,
      INITIATOR,
    ),
    false,
  );
});

test("Wave with both vote rows: earliest voter startedByMe true", () => {
  assert.equal(
    startedByMeFromVoteRows(
      { mySameVoteAt: T0, theirSameVoteAt: T1 },
      INITIATOR,
      INITIATOR,
    ),
    true,
  );
});

test("Wave with both vote rows: second voter startedByMe false", () => {
  assert.equal(
    startedByMeFromVoteRows(
      { mySameVoteAt: T1, theirSameVoteAt: T0 },
      RESPONDER,
      INITIATOR,
    ),
    false,
  );
});

test("equal vote timestamps fall back to firstRippleUserId", () => {
  assert.equal(
    startedByMeFromVoteRows(
      { mySameVoteAt: T0, theirSameVoteAt: T0 },
      INITIATOR,
      INITIATOR,
    ),
    true,
  );
  assert.equal(
    startedByMeFromVoteRows(
      { mySameVoteAt: T0, theirSameVoteAt: T0 },
      RESPONDER,
      INITIATOR,
    ),
    false,
  );
});

test("no pair votes falls back to firstRippleUserId", () => {
  assert.equal(
    startedByMeFromVoteRows(
      { mySameVoteAt: null, theirSameVoteAt: null },
      INITIATOR,
      INITIATOR,
    ),
    true,
  );
  assert.equal(
    startedByMeFromVoteRows(
      { mySameVoteAt: null, theirSameVoteAt: null },
      RESPONDER,
      INITIATOR,
    ),
    false,
  );
  assert.equal(
    startedByMeFromVoteRows(
      { mySameVoteAt: null, theirSameVoteAt: null },
      INITIATOR,
      null,
    ),
    null,
  );
});

test("Date vote timestamps from Postgres compare the same as ISO strings", () => {
  assert.equal(
    startedByMeFromVoteRows(
      { mySameVoteAt: new Date(T0), theirSameVoteAt: new Date(T1) },
      INITIATOR,
    ),
    true,
  );
});

test("mine/theirs follow photos.user_id when user_low_id order is swapped", () => {
  // photo_low belongs to the responder; denorm slots claim the initiator is low.
  const row = {
    userLowId: INITIATOR,
    userHighId: RESPONDER,
    lowPhotoUserId: RESPONDER,
    highPhotoUserId: INITIATOR,
    photoLowId: "photo-aaa",
    photoHighId: "photo-zzz",
  };
  assert.equal(viewerOwnsLowPhoto(row, INITIATOR), false);
  assert.equal(viewerOwnsLowPhoto(row, RESPONDER), true);

  const initiatorSides = pairPhotoIdsForUser(
    {
      photoLowId: "photo-aaa",
      photoHighId: "photo-zzz",
      userLowId: INITIATOR,
      userHighId: RESPONDER,
      lowPhotoUserId: RESPONDER,
      highPhotoUserId: INITIATOR,
    },
    INITIATOR,
  );
  assert.equal(initiatorSides.myPhotoId, "photo-zzz");
  assert.equal(initiatorSides.theirPhotoId, "photo-aaa");
  assert.equal(initiatorSides.otherUserId, RESPONDER);

  const responderSides = pairPhotoIdsForUser(
    {
      photoLowId: "photo-aaa",
      photoHighId: "photo-zzz",
      userLowId: INITIATOR,
      userHighId: RESPONDER,
      lowPhotoUserId: RESPONDER,
      highPhotoUserId: INITIATOR,
    },
    RESPONDER,
  );
  assert.equal(responderSides.myPhotoId, "photo-aaa");
  assert.equal(responderSides.theirPhotoId, "photo-zzz");
});

test("mine/theirs still work when denorm slots match photo owners", () => {
  const row = {
    userLowId: INITIATOR,
    userHighId: RESPONDER,
    lowPhotoUserId: INITIATOR,
    highPhotoUserId: RESPONDER,
  };
  assert.equal(viewerOwnsLowPhoto(row, INITIATOR), true);
  assert.equal(viewerOwnsLowPhoto(row, RESPONDER), false);
});

test("photo ownership falls back to user_low_id only when photo owners are missing", () => {
  assert.equal(
    viewerOwnsLowPhoto({ userLowId: INITIATOR, userHighId: RESPONDER }, INITIATOR),
    true,
  );
  assert.equal(
    viewerOwnsLowPhoto({ userLowId: INITIATOR, userHighId: RESPONDER }, RESPONDER),
    false,
  );
});

test("pairPhotoOwners prefers photos.user_id over denormalised slots", () => {
  assert.deepEqual(
    pairPhotoOwners({
      userLowId: INITIATOR,
      userHighId: RESPONDER,
      lowPhotoUserId: RESPONDER,
      highPhotoUserId: INITIATOR,
    }),
    { lowOwner: RESPONDER, highOwner: INITIATOR },
  );
});

test("Account split inputs: historical respond Wave is true for initiator and false for responder", () => {
  const initiatorView = startedByMeFromVoteRows(
    { mySameVoteAt: T0, theirSameVoteAt: null },
    INITIATOR,
    INITIATOR,
  );
  const responderView = startedByMeFromVoteRows(
    { mySameVoteAt: null, theirSameVoteAt: T0 },
    RESPONDER,
    INITIATOR,
  );
  // Mobile Account: startedByMe true → "Waves other people sent you";
  // false → "Waves you made".
  assert.equal(initiatorView, true);
  assert.equal(responderView, false);
});
