/**
 * First Match paint must not flash pale-moss "white" while photos load.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");

test("theme.matchCanvas is black (Match placeholder, not waterPale)", () => {
  const theme = readFileSync(path.join(root, "theme.ts"), "utf8");
  assert.match(theme, /matchCanvas:\s*"#000000"/);
  assert.match(theme, /waterPale:\s*"#E6EBE0"/);
});

test("Photo dark canvas uses matchCanvas for box and placeholder", () => {
  const photo = readFileSync(path.join(root, "components/Photo.tsx"), "utf8");
  assert.match(photo, /canvasFill = canvas === "dark" \? colors\.matchCanvas/);
  assert.match(photo, /placeholderFill/);
  assert.match(photo, /holdUntilLoad/);
});

test("Match passes dark canvas to top and bottom sides", () => {
  const match = readFileSync(path.join(root, "app/match.tsx"), "utf8");
  assert.match(match, /canvasColor=\{MATCH_CHROME\}/);
  // WaveJoin is self-closing (`/>`); slice to that tag, not a missing </WaveJoin>.
  const start = match.indexOf("<WaveJoin");
  assert.ok(start >= 0);
  const end = match.indexOf("/>", start);
  assert.ok(end > start);
  const waveJoinCall = match.slice(start, end + 2);
  assert.match(waveJoinCall, /canvas:\s*"dark"/);
  assert.ok(
    (waveJoinCall.match(/canvas:\s*"dark"/g) ?? []).length >= 2,
    "top and bottom should both request dark canvas",
  );
  // Top (inbox) may holdUntilLoad; bottom must not — Chris 30 Nov black forever.
  assert.match(waveJoinCall, /holdUntilLoad:\s*Boolean\(offerId\)/);
  assert.doesNotMatch(waveJoinCall, /holdUntilLoad:\s*true/);
  assert.match(match, /bundledSamplePhotoSource|asBundledImageSource/);
  assert.match(match, /localSource:\s*rowUri \? null : theirBundled/);
});

test("08edc50 inbox top flash fix remains (resolveInboxTopPhoto + withhold)", () => {
  const match = readFileSync(path.join(root, "app/match.tsx"), "utf8");
  assert.match(match, /resolveInboxTopPhoto/);
  assert.match(match, /inboxTop\?\.withhold/);
  assert.match(match, /offerId \? null : ripples\[0\]/);
});

test("preview sample inbox seeds multiple received ripples under TEST_PHOTOS", () => {
  const samples = readFileSync(path.join(root, "core/sampleOffers.ts"), "utf8");
  assert.match(samples, /withOptionalSampleOffers/);
  assert.match(samples, /PREVIEW_OFFER_ID_PREFIX/);
  // Specs use `${PREVIEW_OFFER_ID_PREFIX}N` — count waveId rows, not literal offer-N strings.
  const pairs = samples.match(/waveId:\s*"test_wave_/g) ?? [];
  assert.ok(pairs.length >= 7, `expected ≥7 sample offer pairs, got ${pairs.length}`);
  assert.match(samples, /Never written to the API|never POSTed|never the API/i);
});
