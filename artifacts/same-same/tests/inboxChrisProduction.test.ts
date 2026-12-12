/**
 * Production inbox framing — Chris ea2a7866 vs sender 547b8f90 (Dec 2026).
 * Server buildEchoCard uses user_low/high slots; photo_low/high owners can
 * disagree, so mine/myPhotoId can point at the sender's photo until we orient
 * by photos.user_id via GET /photos/mine ids.
 */
import assert from "node:assert/strict";
import { test } from "node:test";

import { offerFromCard } from "../backend/http";
import {
  orientOfferForViewer,
  stackOrientedInboxPair,
  viewerOwnedPhotoIds,
} from "../core/waves";

const CHRIS = "ea2a7866-81ce-4177-9369-b7bf553a4b70";
const SENDER = "547b8f90-dceb-4ed4-9bf1-4c95cc94835f";

/** Wire card as returned for Chris user_high on all three pending echoes. */
function chrisInboxWire(chrisPhotoId: string, senderPhotoId: string, echoId: string) {
  return {
    id: echoId,
    createdAt: "2026-12-12T17:53:05.468Z",
    state: "pending",
    theme: "christmas",
    mine: { id: senderPhotoId },
    theirs: { id: chrisPhotoId },
  };
}

const SENDER_ELF = "f2bd1e64-1622-41ca-8ab2-9ffea0cbb976";
const CHRIS_PHOTOS = [
  "3fba56ea-1641-4e58-a89b-86372e4b5678", // card 1 tree — newest echo
  "aadbab81-4b30-4e79-89cf-81be5da888cf", // card 2 reindeer — middle
  "9cb549f5-52e7-419d-bf41-611c72f97cff", // card 3 wallpaper — oldest
] as const;

test("Neon ground truth: API mine is sender photo for all three Chris inbox rows", () => {
  for (const chrisPhoto of CHRIS_PHOTOS) {
    const offer = offerFromCard(
      chrisInboxWire(chrisPhoto, SENDER_ELF, `echo-${chrisPhoto.slice(0, 8)}`),
    );
    assert.ok(offer);
    assert.equal(offer!.myPhotoId, SENDER_ELF);
    assert.equal(offer!.theirPhotoId, chrisPhoto);
  }
  void CHRIS;
  void SENDER;
});

test("ledger-only orient fixes only the echo whose Chris photo is in ripples (card 2)", () => {
  const ripplesOnly = [{ photoId: "aadbab81-4b30-4e79-89cf-81be5da888cf" }];
  const owned = viewerOwnedPhotoIds(ripplesOnly);
  const cases = [
    { chris: CHRIS_PHOTOS[0], expectTop: SENDER_ELF },
    { chris: CHRIS_PHOTOS[1], expectTop: CHRIS_PHOTOS[1] },
    { chris: CHRIS_PHOTOS[2], expectTop: SENDER_ELF },
  ];
  for (const { chris, expectTop } of cases) {
    const offer = offerFromCard(chrisInboxWire(chris, SENDER_ELF, "x"))!;
    const oriented = orientOfferForViewer(offer, owned);
    const [top] = stackOrientedInboxPair(
      { photoId: oriented.myPhotoId },
      { photoId: oriented.theirPhotoId },
    );
    assert.equal(top.photoId, expectTop, `chris photo ${chris}`);
  }
});

test("server /photos/mine ownership orients all three with Chris on top", () => {
  const owned = viewerOwnedPhotoIds([], CHRIS_PHOTOS);
  for (const chris of CHRIS_PHOTOS) {
    const offer = offerFromCard(chrisInboxWire(chris, SENDER_ELF, "x"))!;
    const oriented = orientOfferForViewer(offer, owned);
    assert.equal(oriented.myPhotoId, chris);
    assert.equal(oriented.theirPhotoId, SENDER_ELF);
    const [top] = stackOrientedInboxPair(
      { photoId: oriented.myPhotoId },
      { photoId: oriented.theirPhotoId },
    );
    assert.equal(top.photoId, chris);
  }
});