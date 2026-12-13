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