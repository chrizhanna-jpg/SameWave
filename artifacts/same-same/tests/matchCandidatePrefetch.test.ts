import assert from "node:assert/strict";
import { test } from "node:test";

import {
  collectMatchCandidatePrefetchUrls,
  prefetchMatchCandidateImages,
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
  let photoSourceCalls = 0;
  const backend = {
    photoSource: async () => {
      photoSourceCalls += 1;
      return { uri: DISPLAY, headers: { Authorization: "Bearer t" } };
    },
  };
  const warmed: string[] = [];
  prefetchMatchCandidateImages({
    backend: backend as never,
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
  assert.equal(photoSourceCalls, 0);
  assert.ok(warmed.includes(PREVIEW));
  assert.ok(warmed.includes(DISPLAY));
});

test("prefetchMatchCandidateImages uses photoSource for authed api image uris", async () => {
  let photoSourceCalls = 0;
  const apiDisplay =
    "https://samewave.onrender.com/api/photos/11111111-1111-4111-8111-111111111111/image";
  const backend = {
    photoSource: async () => {
      photoSourceCalls += 1;
      return { uri: apiDisplay, headers: { Authorization: "Bearer t" } };
    },
  };
  prefetchMatchCandidateImages({
    backend: backend as never,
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
    warmAuthedSource: () => undefined,
  });
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
  assert.equal(photoSourceCalls, 1);
});

test("prefetchMatchCandidateImages warms next three rows with authed photoSource", async () => {
  const authed: Array<{ uri: string; headers: Record<string, string> }> = [];
  let photoSourceCalls = 0;
  const apiDisplay =
    "https://samewave.onrender.com/api/photos/11111111-1111-4111-8111-111111111111/image";
  const backend = {
    photoSource: async (id: string) => {
      photoSourceCalls += 1;
      return {
        uri: `${apiDisplay.replace("11111111-1111-4111-8111-111111111111", id)}`,
        headers: { Authorization: `Bearer ${id}` },
      };
    },
  };
  const ids = [
    "11111111-1111-4111-8111-111111111111",
    "22222222-2222-4222-8222-222222222222",
    "33333333-3333-4333-8333-333333333333",
    "44444444-4444-4444-8444-444444444444",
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
    backend: backend as never,
    deck,
    startIndex: 1,
    count: 3,
    previewUrl: deckPreviewUrlFromDisplay,
    warmAuthedSource: (source) => authed.push(source),
  });
  await new Promise<void>((resolve) => setTimeout(resolve, 5));
  assert.equal(photoSourceCalls, 3);
  assert.equal(authed.length, 3);
  assert.ok(authed.every((s) => Boolean(s.headers.Authorization?.startsWith("Bearer "))));
});