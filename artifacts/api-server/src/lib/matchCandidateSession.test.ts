import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

const photosRoute = readFileSync(
  path.join(path.dirname(new URL(import.meta.url).pathname), "../routes/photos.ts"),
  "utf8",
);

test("candidates scopes different votes to upload session", () => {
  const start = photosRoute.indexOf('router.get("/photos/candidates"');
  assert.ok(start >= 0);
  const slice = photosRoute.slice(start);
  assert.match(slice, /v\.verdict = 'same'/);
  assert.match(slice, /v\.verdict = 'different'/);
  assert.match(slice, /v\.voter_photo_id = \$\{sessionVoterPhotoId\}/);
  assert.match(slice, /v\.created_at >= \$\{sessionStartedAtExpr\}/);
  assert.doesNotMatch(slice, /interval '24 hours'/);
  assert.match(slice, /FROM seen_photos s/);
  assert.doesNotMatch(
    slice,
    /seen_photos s[\s\S]{0,120}created_at > now\(\)/,
  );
});

test("upload still clears seen_photos for a fresh session", () => {
  assert.match(photosRoute, /delete\(seenPhotosTable\)/);
});