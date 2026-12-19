import assert from "node:assert/strict";
import { test } from "node:test";

import {
  matchCandidateBlurHoldSide,
  matchCandidatePhotoSide,
} from "../core/matchCandidatePhotoSide";
import type { Candidate } from "../core/types";

function row(over: Partial<Candidate> & Pick<Candidate, "id" | "uri">): Candidate {
  return {
    score: 1,
    createdAt: null,
    theme: null,
    emotion: null,
    ...over,
  };
}

test("matchCandidatePhotoSide uses public uri without photoSource round-trip", () => {
  const side = matchCandidatePhotoSide(
    row({
      id: "s1",
      uri: "https://images.unsplash.com/photo-1?w=960",
      previewUri: "data:image/jpeg;base64,abc",
    }),
  );
  assert.equal(side.uri, "https://images.unsplash.com/photo-1?w=960");
  assert.equal(side.ownPhotoId, undefined);
  assert.equal(side.inlinePreviewUri, "data:image/jpeg;base64,abc");
});

test("matchCandidatePhotoSide uses authed stream + inline preview for api image uris", () => {
  const side = matchCandidatePhotoSide(
    row({
      id: "11111111-1111-4111-8111-111111111111",
      uri: "/api/photos/11111111-1111-4111-8111-111111111111/image",
      previewUri: "data:image/jpeg;base64,preview",
    }),
  );
  assert.equal(side.uri, null);
  assert.equal(side.ownPhotoId, "11111111-1111-4111-8111-111111111111");
  assert.equal(side.inlinePreviewUri, "data:image/jpeg;base64,preview");
});

test("matchCandidateBlurHoldSide uses public deck-preview, not authed image stream", () => {
  const id = "11111111-1111-4111-8111-111111111111";
  const side = matchCandidateBlurHoldSide(
    row({
      id,
      uri: `/api/photos/${id}/image`,
      previewUri: "data:image/jpeg;base64,preview",
    }),
  );
  assert.equal(side.ownPhotoId, undefined);
  assert.equal(side.inlinePreviewUri, "data:image/jpeg;base64,preview");
  assert.equal(side.uri, null);
});

test("matchCandidateBlurHoldSide paints deck-preview uri when no inline data", () => {
  const id = "22222222-2222-4222-8222-222222222222";
  const side = matchCandidateBlurHoldSide(
    row({
      id,
      uri: `/api/photos/${id}/image`,
    }),
  );
  assert.equal(side.ownPhotoId, undefined);
  assert.match(side.uri ?? "", /deck-preview/);
});