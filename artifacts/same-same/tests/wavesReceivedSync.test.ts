/**
 * Someone else waves back on the user's Ripple. The mutual row arrives only
 * from GET /echoes/mine (no local ceremony, no optimistic id). "Waves (N new)"
 * and the tab badge must rise by 1 and stay up until that tile is opened
 * from the list — including when a later sync remaps the echo id.
 *
 * The server card's createdAt is when the user first offered (often before
 * this device's baseline). Catch time is mutualAt. Using createdAt would
 * hide the Wave as pre-baseline and the new count would stay 0.
 */
import assert from "node:assert/strict";
import { test } from "node:test";

import { createHttpBackend } from "../backend/http";
import { splitAccountWavesByStarter } from "../core/accountLists";
import { demoInboxBuildEnabled, mergeDemoInboxWaves } from "../core/demoInbox";
import { pendingRipplesCount } from "../core/pendingRipplesCount";
import type { Offer, Wave } from "../core/types";
import {
  appendWaveSeenTokens,
  dedupeWavesByPhotoPair,
  mergeWaves,
  sortWaves,
  unseenWaves,
} from "../core/waves";
import { wavesTabBadgeCount } from "../core/wavesTabBadge";

const BASELINE = "2026-11-01T00:00:00.000Z";
const NOW = Date.parse("2026-12-05T22:11:00.000Z");

const MINE_PHOTO = "11111111-1111-4111-8111-111111111111";
const THEIR_PHOTO = "22222222-2222-4222-8222-222222222222";
const OLD_MINE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const OLD_THEIRS = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

interface Call {
  method: string;
  url: string;
}

function side(
  id: string,
  capturedAt: string,
): Record<string, unknown> {
  return {
    id,
    uri: `/api/photos/${id}/image`,
    countryCode: "GB",
    captureCountryCode: "GB",
    captureCountrySource: "photo",
    capturedAt,
    createdAt: "2026-09-01 12:00:00",
    theme: "coast",
    emotion: "calm",
  };
}

/** Shape GET /echoes/mine actually returns (Postgres timestamps, no Z). */
function echoCard(input: {
  id: string;
  createdAt: string;
  mutualAt: string;
  startedByMe: boolean;
  mineId: string;
  theirId: string;
  mineCapturedAt: string;
  theirCapturedAt: string;
}): Record<string, unknown> {
  return {
    id: input.id,
    state: "mutual",
    theme: "coast",
    createdAt: input.createdAt,
    mutualAt: input.mutualAt,
    startedByMe: input.startedByMe,
    youSentFirst: input.startedByMe,
    mine: side(input.mineId, input.mineCapturedAt),
    theirs: {
      ...side(input.theirId, input.theirCapturedAt),
      countryCode: "FR",
      captureCountryCode: "FR",
      captureCountrySource: "gps",
    },
  };
}

const olderCard = echoCard({
  id: "echo-older-mutual",
  createdAt: "2026-11-20 08:00:00",
  mutualAt: "2026-11-20 09:30:00.500000",
  startedByMe: false,
  mineId: OLD_MINE,
  theirId: OLD_THEIRS,
  mineCapturedAt: "2020-01-01 00:00:00",
  theirCapturedAt: "2021-06-01 00:00:00",
});

function receivedCard(id: string): Record<string, unknown> {
  return echoCard({
    id,
    // Offer was created before this device's baseline. Catch time is mutualAt.
    createdAt: "2026-10-15 09:00:00",
    mutualAt: "2026-12-05 22:10:00.123456",
    startedByMe: true,
    mineId: MINE_PHOTO,
    theirId: THEIR_PHOTO,
    mineCapturedAt: "2020-01-01 00:00:00",
    theirCapturedAt: "2024-06-01 00:00:00",
  });
}

function fakeMine(echoes: unknown[]) {
  const calls: Call[] = [];
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ method: init?.method ?? "GET", url: String(input) });
    return new Response(JSON.stringify({ echoes }), { status: 200 });
  }) as typeof fetch;
  const backend = createHttpBackend({
    origin: "https://api.example/",
    fetchImpl,
    getToken: async () => "cached-token",
  });
  return { backend, calls };
}

/** Same list the Waves tab new-count reads after mergeIncomingWaves. */
function wavesForUnopened(waves: readonly Wave[]): Wave[] {
  const merged = demoInboxBuildEnabled() ? mergeDemoInboxWaves(waves) : waves;
  return sortWaves(dedupeWavesByPhotoPair(merged));
}

function countNew(waves: readonly Wave[], seen: readonly string[]): Wave[] {
  return unseenWaves(wavesForUnopened(waves), seen, BASELINE);
}

test("received Wave from /echoes/mine counts as 1 new until the list tap", async () => {
  const olderLocal: Wave = {
    id: "echo-older-mutual",
    formedAt: "2026-11-20T09:30:00.500Z",
    startedByMe: false,
    mine: {
      photoId: OLD_MINE,
      uri: `/api/photos/${OLD_MINE}/image`,
      countryCode: "GB",
      takenAt: "2020-01-01T00:00:00.000Z",
    },
    theirs: {
      photoId: OLD_THEIRS,
      uri: `/api/photos/${OLD_THEIRS}/image`,
      countryCode: "FR",
      takenAt: "2021-06-01T00:00:00.000Z",
    },
  };
  const offers: Offer[] = [
    {
      id: "inbox-offer-1",
      myPhotoId: "pending-mine-1",
      theirPhotoId: "pending-their-1",
      createdAt: "2026-12-05T18:00:00.000Z",
      myUri: null,
      theirUri: null,
    },
    {
      id: "inbox-offer-2",
      myPhotoId: "pending-mine-2",
      theirPhotoId: "pending-their-2",
      createdAt: "2026-12-05T17:00:00.000Z",
      myUri: null,
      theirUri: null,
    },
  ];

  let seen = appendWaveSeenTokens([], olderLocal);
  let local: Wave[] = [olderLocal];
  assert.equal(countNew(local, seen).length, 0);
  assert.equal(
    wavesTabBadgeCount(pendingRipplesCount(offers, local), countNew(local, seen).length),
    2,
  );

  const firstId = "8f3c2a10-6b4e-4d2a-9c11-aa0000000001";
  const first = fakeMine([receivedCard(firstId), olderCard]);
  const remote = await first.backend.listWaves();
  assert.equal(first.calls.length, 1);
  assert.match(first.calls[0]!.url, /\/echoes\/mine$/);
  assert.equal(first.calls[0]!.method, "GET");

  const received = remote.find((wave) => wave.mine.photoId === MINE_PHOTO);
  assert.ok(received);
  assert.equal(received.id, firstId);
  assert.equal(received.startedByMe, true);
  assert.equal(received.formedAt, "2026-12-05T22:10:00.123Z");
  assert.ok(Date.parse(received.formedAt!) >= Date.parse(BASELINE));
  assert.ok(Date.parse(received.formedAt!) > Date.parse("2026-10-15T09:00:00.000Z"));

  local = mergeWaves(local, remote, NOW, { protectIds: new Set(seen) });
  const strip = wavesForUnopened(local);
  assert.equal(strip[0]?.id, firstId, "just-received Wave is leftmost");
  assert.deepEqual(
    strip.map((wave) => wave.id).slice(0, 2),
    [firstId, "echo-older-mutual"],
  );

  let fresh = countNew(local, seen);
  assert.equal(fresh.length, 1);
  assert.equal(fresh[0]?.id, firstId);
  assert.equal(
    splitAccountWavesByStarter(strip).wavesOthersSentYou.some((wave) => wave.id === firstId),
    true,
  );
  assert.equal(
    wavesTabBadgeCount(pendingRipplesCount(offers, local), fresh.length),
    3,
  );

  // Later sync remaps the echo id. Still the same photo pair, still unopened.
  const remappedId = "8f3c2a10-6b4e-4d2a-9c11-bb0000000002";
  const second = fakeMine([receivedCard(remappedId), olderCard]);
  const remoteAgain = await second.backend.listWaves();
  local = mergeWaves(local, remoteAgain, NOW, { protectIds: new Set(seen) });
  fresh = countNew(local, seen);
  assert.equal(fresh.length, 1);
  assert.equal(fresh[0]?.id, remappedId);
  assert.equal(wavesForUnopened(local)[0]?.id, remappedId);
  assert.equal(
    wavesTabBadgeCount(pendingRipplesCount(offers, local), fresh.length),
    3,
  );

  // Tile tap on the Waves list (markWaveSeen → id + photo-pair token).
  const opened = wavesForUnopened(local).find((wave) => wave.mine.photoId === MINE_PHOTO);
  assert.ok(opened);
  seen = appendWaveSeenTokens(seen, opened);
  fresh = countNew(local, seen);
  assert.equal(fresh.length, 0);
  assert.equal(
    wavesTabBadgeCount(pendingRipplesCount(offers, local), fresh.length),
    2,
  );

  // Another id remap after the tap stays cleared via the photo-pair token.
  const thirdId = "8f3c2a10-6b4e-4d2a-9c11-cc0000000003";
  const third = fakeMine([receivedCard(thirdId), olderCard]);
  local = mergeWaves(local, await third.backend.listWaves(), NOW, {
    protectIds: new Set(seen),
  });
  assert.equal(countNew(local, seen).length, 0);
  assert.equal(wavesForUnopened(local)[0]?.id, thirdId);
});
