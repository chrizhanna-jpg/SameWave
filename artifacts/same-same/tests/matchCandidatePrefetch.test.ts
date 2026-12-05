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

test("prefetchMatchCandidateImages warms preview and HD for next rows", async () => {
  const prefetched: string[] = [];
  const backend = {
    photoSource: async () => ({
      uri: DISPLAY,
      headers: undefined,
    }),
  };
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
    count: 2,
    prefetch: (url) => prefetched.push(url),
    previewUrl: deckPreviewUrlFromDisplay,
  });
  assert.ok(prefetched.includes(PREVIEW));
  assert.ok(prefetched.includes(DISPLAY));
});