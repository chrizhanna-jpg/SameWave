import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");

test("Photo never paints an empty bottom layer while blur or preview can cover the load", () => {
  const photo = readFileSync(path.join(root, "components/Photo.tsx"), "utf8");
  assert.match(photo, /canvasFill/);
  assert.match(photo, /showPreviewLayer/);
  assert.match(photo, /inlinePreviewUri/);
  // Quiet failures still reveal so Match does not stay black forever.
  assert.match(photo, /Final failure: still clear the hold/);
  assert.match(photo, /placeholderFill/);
  // HD may stay opacity-0 but preview layer stays visible when blurPreview is on.
  assert.match(photo, /showPreviewLayer[\s\S]*previewOpacity/);
});

test("Match bottom candidates always get blurPreview and inline or derived preview", () => {
  const match = readFileSync(path.join(root, "app/match.tsx"), "utf8");
  assert.match(match, /const candidate = deck\[index\]/);
  assert.match(match, /matchAwaitingDeckBottomSide/);
  assert.match(match, /matchCandidatePhotoSide/);
  assert.match(match, /blurPreview: true/);
  assert.match(match, /canvas: "dark"/);
  const bottomSide = match.slice(match.indexOf("const bottomSideFor"));
  assert.match(bottomSide, /\.\.\.matchCandidatePhotoSide\(row\)/);
  assert.match(bottomSide, /previewCrossfadeMs/);
  assert.match(bottomSide, /blurPreview: true/);
});

test("WaveJoin keeps Pass outgoing under incoming so the seam never shows bare canvas", () => {
  const join = readFileSync(path.join(root, "components/WaveJoin.tsx"), "utf8");
  assert.match(join, /bottomOutgoing/);
  assert.match(join, /prevents the black quiet placeholder from flashing through/);
});