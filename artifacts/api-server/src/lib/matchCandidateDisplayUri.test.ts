import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

const photosRoute = readFileSync(
  path.join(path.dirname(new URL(import.meta.url).pathname), "../routes/photos.ts"),
  "utf8",
);

test("candidates mapper prefers stock CDN then public R2 display uri", () => {
  const start = photosRoute.indexOf('router.get("/photos/candidates"');
  assert.ok(start >= 0);
  const mapStart = photosRoute.indexOf("const photos = (rows.rows", start);
  assert.ok(mapStart >= 0);
  const slice = photosRoute.slice(start, mapStart + 2500);
  assert.match(slice, /p\.display_key AS "displayKey"/);
  assert.match(slice, /p\.original_key AS "originalKey"/);
  assert.match(slice, /stockPhotoCdnUrl\(id, 960\)/);
  assert.match(slice, /resolveServedImageUri\(/);
  assert.match(slice, /preferredImageKey\(/);
  assert.match(slice, /cdnUri \|\|[\s\S]*publicDisplayUri/);
  assert.match(
    slice,
    /`\/api\/photos\/\$\{encodeURIComponent\(id\)\}\/image`/,
  );
});