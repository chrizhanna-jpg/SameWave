import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  ACCOUNT_WAVES_CREATED_MENU_SUBTITLE,
  ACCOUNT_WAVES_OTHERS_SENT_TITLE,
  ACCOUNT_WAVES_RECEIVED_MENU_SUBTITLE,
  ACCOUNT_WAVES_YOU_CREATED_TITLE,
  parseAccountWavesFilter,
  buildAccountRippleOffers,
  buildAccountSentRipples,
  buildUploadMomentRows,
  isUploadOnlyPastMoment,
  splitAccountWavesByStarter,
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

test("splitAccountWavesByStarter sorts into created vs others-sent sections", () => {
  const { wavesYouCreated, wavesOthersSentYou } = splitAccountWavesByStarter([
    {
      id: "a",
      formedAt: "2026-01-02T00:00:00.000Z",
      startedByMe: true,
      mine: { photoId: "m1", uri: null, countryCode: "GB", takenAt: null },
      theirs: { photoId: "t1", uri: null, countryCode: "DE", takenAt: null },
    },
    {
      id: "b",
      formedAt: "2026-01-01T00:00:00.000Z",
      startedByMe: false,
      mine: { photoId: "m2", uri: null, countryCode: "GB", takenAt: null },
      theirs: { photoId: "t2", uri: null, countryCode: "DE", takenAt: null },
    },
    {
      id: "c",
      formedAt: "2026-01-03T00:00:00.000Z",
      startedByMe: null,
      mine: { photoId: "m3", uri: null, countryCode: "GB", takenAt: null },
      theirs: { photoId: "t3", uri: null, countryCode: "DE", takenAt: null },
    },
  ]);
  assert.deepEqual(wavesOthersSentYou.map((w) => w.id), ["a"]);
  assert.deepEqual(wavesYouCreated.map((w) => w.id), ["b"]);
  assert.deepEqual(
    [wavesYouCreated, wavesOthersSentYou].flat().map((w) => w.id).includes("c"),
    false,
  );
});

test("splitAccountWavesByStarter uses youSentFirst when startedByMe is null", () => {
  const { wavesYouCreated, wavesOthersSentYou } = splitAccountWavesByStarter([
    {
      id: "ripple-only",
      formedAt: "2026-12-10T15:50:39.000Z",
      startedByMe: null,
      youSentFirst: true,
      mine: { photoId: "elf", uri: null, countryCode: "GB", takenAt: null },
      theirs: { photoId: "holly", uri: null, countryCode: "DE", takenAt: null },
    },
  ]);
  assert.deepEqual(wavesOthersSentYou.map((w) => w.id), ["ripple-only"]);
  assert.equal(wavesYouCreated.length, 0);
});

test("account Your Waves screen filters by starter route param", () => {
  const wavesSrc = readFileSync(path.join(root, "app/account-your-waves.tsx"), "utf8");
  assert.match(wavesSrc, /parseAccountWavesFilter/);
  assert.match(wavesSrc, /splitAccountWavesByStarter/);
  assert.match(wavesSrc, /ACCOUNT_WAVES_CREATED_EMPTY/);
  assert.match(wavesSrc, /ACCOUNT_WAVES_RECEIVED_EMPTY/);
  assert.equal(parseAccountWavesFilter("created"), "created");
  assert.equal(parseAccountWavesFilter("received"), "received");
  assert.equal(parseAccountWavesFilter(undefined), "created");
  assert.equal(ACCOUNT_WAVES_YOU_CREATED_TITLE, "Waves you made");
  assert.equal(ACCOUNT_WAVES_OTHERS_SENT_TITLE, "Waves other people sent you");
  assert.equal(
    ACCOUNT_WAVES_RECEIVED_MENU_SUBTITLE,
    "Their Wave in response to your Ripple",
  );
});

test("waveFromCard maps startedByMe from API", () => {
  const { waveFromCard } = require("../backend/http") as {
    waveFromCard: (raw: unknown) => { startedByMe?: boolean | null };
  };
  const wave = waveFromCard({
    id: "w",
    state: "mutual",
    createdAt: "2026-01-01T00:00:00Z",
    mutualAt: "2026-01-01T00:00:00Z",
    startedByMe: true,
    mine: { id: "a", uri: "https://a" },
    theirs: { id: "b", uri: "https://b" },
  });
  assert.equal(wave?.startedByMe, true);
  const pending = waveFromCard({
    id: "p",
    state: "pending",
    createdAt: "2026-01-01T00:00:00Z",
    startedByMe: true,
    mine: { id: "a", uri: "https://a" },
    theirs: { id: "b", uri: "https://b" },
  });
  assert.equal(pending?.startedByMe, undefined);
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
  assert.match(account, /filter: "created"/);
  assert.match(account, /filter: "received"/);
  assert.match(account, /Ripples you sent/);
  assert.match(account, /ACCOUNT_WAVES_YOU_CREATED_TITLE/);
  assert.match(account, /ACCOUNT_WAVES_OTHERS_SENT_TITLE/);
  assert.match(account, /ACCOUNT_WAVES_CREATED_MENU_SUBTITLE/);
  assert.match(account, /ACCOUNT_WAVES_RECEIVED_MENU_SUBTITLE/);
  assert.doesNotMatch(account, /Your Waves/);
  assert.doesNotMatch(account, /pairList/);
  assert.doesNotMatch(account, /how-it-works/);
  assert.equal(ACCOUNT_WAVES_CREATED_MENU_SUBTITLE.length > 0, true);
  assert.equal(ACCOUNT_WAVES_RECEIVED_MENU_SUBTITLE.length > 0, true);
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