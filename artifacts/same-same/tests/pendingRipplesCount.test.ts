import assert from "node:assert/strict";
import { test } from "node:test";

import { pendingRipplesCount } from "../core/pendingRipplesCount";
import type { Offer, Wave } from "../core/types";

const offer = (id: string, my: string, their: string): Offer => ({
  id,
  myPhotoId: my,
  theirPhotoId: their,
  createdAt: "2026-12-01T00:00:00Z",
  myUri: null,
  theirUri: null,
});

const wave = (my: string, their: string): Wave => ({
  id: "w1",
  formedAt: "2026-12-01T00:00:00Z",
  mine: { photoId: my, uri: null, countryCode: "GB", takenAt: null },
  theirs: { photoId: their, uri: null, countryCode: "FR", takenAt: null },
});

test("pendingRipplesCount excludes offers that already have a mutual Wave", () => {
  const offers: Offer[] = [offer("o1", "a", "b"), offer("o2", "c", "d")];
  const waves: Wave[] = [wave("a", "b")];
  assert.equal(pendingRipplesCount(offers, waves), 1);
});