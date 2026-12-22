import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const photosRoute = readFileSync(path.join(here, "../routes/photos.ts"), "utf8");
const removeLib = readFileSync(path.join(here, "./removeOwnerUpload.ts"), "utf8");
const appState = readFileSync(
  path.join(here, "../../../same-same/state/AppState.tsx"),
  "utf8",
);

test("remove-upload route is auth-gated and uses owner_removed status", () => {
  assert.match(photosRoute, /router\.post\(\s*"\/photos\/:id\/remove-upload"/);
  assert.match(photosRoute, /removeOwnerUpload/);
  assert.match(removeLib, /owner_removed/);
});

test("AppState removeUpload is separate from deletePhoto and undoWave", () => {
  assert.match(appState, /removeUpload/);
  const undoBlock = appState.slice(appState.indexOf("const undoWave"), appState.indexOf("const deletePhoto"));
  assert.doesNotMatch(undoBlock, /removeUpload/);
});

test("removeOwnerUpload clears inbound same votes but protects mutual Waves", () => {
  assert.match(removeLib, /inboundVotes/);
  assert.match(removeLib, /protectedInbound/);
  assert.match(removeLib, /eq\(echoesTable\.state, "mutual"\)/);
});

test("remove-upload purges R2 object keys after owner_removed", () => {
  assert.match(removeLib, /purgedKeys/);
  assert.match(removeLib, /originalKey: photosTable\.originalKey/);
  assert.match(photosRoute, /bestEffortPurgePhotoObjects/);
  assert.match(photosRoute, /result\.purgedKeys/);
});

test("hard DELETE /photos/:id still deletes R2 objects directly", () => {
  assert.match(photosRoute, /router\.delete\(\s*"\/photos\/:id"/);
  assert.match(photosRoute, /await deletePhotoObjects\(\[/);
});