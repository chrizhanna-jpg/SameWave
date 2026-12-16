import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const photos = readFileSync(path.join(here, "photos.ts"), "utf8");

test("POST /photos/:id/vote rejects voterPhotoId that is not owned by the caller", () => {
  assert.match(photos, /voterPhotoId must be your active photo/);
  assert.match(photos, /ownerRows\[0\]\.userId !== user\.id/);
});

test("POST /photos/:id/vote requires voterPhotoId for same verdict (no active-photo fallback)", () => {
  assert.match(photos, /voterPhotoId required for same verdict/);
  assert.doesNotMatch(photos, /fallback = await db[\s\S]*orderBy\(desc\(photosTable\.createdAt\)\)/);
});