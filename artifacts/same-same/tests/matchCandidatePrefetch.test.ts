import assert from "node:assert/strict";
import { test } from "node:test";

import {
  collectMatchCandidatePrefetchUrls,
  MATCH_DECK_LEAD_PREFETCH_COUNT,
  prefetchMatchCandidateImages,
  prefetchMatchDeckLead,
} from "../core/matchCandidatePrefetch";
import { deckPreviewUrlFromDisplay } from "../core/photoBlurPreview";

const DISPLAY =
  "https://pub-3a1b018107ce45e59f0b7de33b8f4f04.r2.dev/photos/11111111-1111-4111-8111-111111111111/display";
const PREVIEW =
  "https://pub-3a1b018107ce45e59f0b7de33b8f4f04.r2.dev/photos/11111111-1111-4111-8111-111111111111/deck-preview";

test("collectMatchCandidatePrefetchUrls derives display and preview", () => {
  const row = {
    id: "11111111-1111-4111-8111-111111111111",
    score: 1,
    uri: DISPLAY,
    createdAt: null,
    theme: null,
    emotion: null,
  };
  assert.deepEqual(
    collectMatchCandidatePrefetchUrls({ row, previewUrl: deckPreviewUrlFromDisplay }),
    { display: DISPLAY, preview: PREVIEW },
  );
});

test("collectMatchCandidatePrefetchUrls prefers API inline preview over derived deck-preview", () => {
  const inline = "data:image/jpeg;base64,aGVsbG8=";
  const row = {
    id: "11111111-1111-4111-8111-111111111111",
    score: 1,
    uri: DISPLAY,
    previewUri: inline,
    createdAt: null,
    theme: null,
    emotion: null,
  };
  assert.deepEqual(
    collectMatchCandidatePrefetchUrls({ row, previewUrl: deckPreviewUrlFromDisplay }),
    { display: DISPLAY, preview: inline },
  );
});

test("prefetchMatchCandidateImages warms preview for R2 display without photoSource", () => {
  const warmed: string[] = [];
  prefetchMatchCandidateImages({
    deck: [
      {
        id: "11111111-1111-4111-8111-111111111111",
        score: 1,
        uri: DISPLAY,
        createdAt: null,
        theme: null,
        emotion: null,
      },
    ],
    startIndex: 0,
    count: 1,
    previewUrl: deckPreviewUrlFromDisplay,
    warmPublicUrl: (url) => warmed.push(url),
  });
  assert.ok(warmed.includes(PREVIEW));
  assert.ok(warmed.includes(DISPLAY));
});

test("prefetchMatchCandidateImages warms deck-preview only for authed api image uris", () => {
  const warmed: string[] = [];
  const apiDisplay =
    "https://samewave.onrender.com/api/photos/11111111-1111-4111-8111-111111111111/image";
  prefetchMatchCandidateImages({
    deck: [
      {
        id: "11111111-1111-4111-8111-111111111111",
        score: 1,
        uri: apiDisplay,
        createdAt: null,
        theme: null,
        emotion: null,
      },
    ],
    startIndex: 0,
    count: 1,
    previewUrl: deckPreviewUrlFromDisplay,
    warmPublicUrl: (url) => warmed.push(url),
  });
  assert.deepEqual(warmed, [PREVIEW, PREVIEW]);
});

test("prefetchMatchDeckLead warms lead deck-previews and public display uris on deck arrival", () => {
  const warmed: string[] = [];
  const ids = [
    "11111111-1111-4111-8111-111111111111",
    "22222222-2222-4222-8222-222222222222",
    "33333333-3333-4333-8333-333333333333",
    "44444444-4444-4444-8444-444444444444",
    "55555555-5555-4555-8555-555555555555",
    "66666666-6666-4666-8666-666666666666",
  ];
  const deck = ids.map((id) => ({
    id,
    score: 1,
    uri: `/api/photos/${id}/image`,
    createdAt: null,
    theme: null,
    emotion: null,
  }));
  prefetchMatchDeckLead({
    deck,
    previewUrl: deckPreviewUrlFromDisplay,
    warmPublicUrl: (url) => warmed.push(url),
  });
  const lead = Math.min(ids.length, MATCH_DECK_LEAD_PREFETCH_COUNT);
  assert.equal(warmed.length, lead * 2);
  assert.ok(warmed.every((url) => url.includes("deck-preview")));
});

test("prefetchMatchCandidateImages skips deck-preview warm when previewUri is inline data", () => {
  const warmed: string[] = [];
  const inline = "data:image/jpeg;base64,aGVsbG8=";
  prefetchMatchCandidateImages({
    deck: [
      {
        id: "11111111-1111-4111-8111-111111111111",
        score: 1,
        uri: DISPLAY,
        previewUri: inline,
        createdAt: null,
        theme: null,
        emotion: null,
      },
    ],
    startIndex: 0,
    count: 1,
    previewUrl: deckPreviewUrlFromDisplay,
    warmPublicUrl: (url) => warmed.push(url),
  });
  assert.deepEqual(warmed, [DISPLAY]);
});

test("prefetchMatchCandidateImages never calls photoSource for upcoming authed rows", () => {
  const warmed: string[] = [];
  const ids = [
    "11111111-1111-4111-8111-111111111111",
    "22222222-2222-4222-8222-222222222222",
    "33333333-3333-4333-8333-333333333333",
  ];
  const deck = ids.map((id) => ({
    id,
    score: 1,
    uri: `/api/photos/${id}/image`,
    createdAt: null,
    theme: null,
    emotion: null,
  }));
  prefetchMatchCandidateImages({
    deck,
    startIndex: 0,
    count: 3,
    previewUrl: deckPreviewUrlFromDisplay,
    warmPublicUrl: (url) => warmed.push(url),
  });
  assert.equal(warmed.length, 6);
  assert.ok(warmed.every((url) => url.includes("deck-preview")));
});