import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

function readPhotosRouteSource(): string {
  const candidates = [
    path.resolve(process.cwd(), "src/routes/photos.ts"),
    path.join(path.dirname(new URL(import.meta.url).pathname), "../routes/photos.ts"),
  ];
  for (const candidate of candidates) {
    try {
      return readFileSync(candidate, "utf8");
    } catch {
      /* next */
    }
  }
  throw new Error("photos.ts route source not found");
}

const photosRoute = readPhotosRouteSource();

test("candidates mapper uses resolveMatchCandidatePhotoUri and direct-images header", () => {
  const start = photosRoute.indexOf('router.get("/photos/candidates"');
  assert.ok(start >= 0);
  const mapStart = photosRoute.indexOf("const photos = (rows.rows", start);
  assert.ok(mapStart >= 0);
  const slice = photosRoute.slice(start, mapStart + 1200);
  assert.match(slice, /p\.display_key AS "displayKey"/);
  assert.match(slice, /resolveMatchCandidatePhotoUri\(/);
  assert.match(slice, /wantsDirectCandidateImages\(req\.headers\)/);
});