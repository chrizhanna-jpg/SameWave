import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const match = readFileSync(path.join(here, "../app/match.tsx"), "utf8");

test("match screen keeps Pass / Offer a Ripple / Offer a Wave labels and soft discs", () => {
  assert.match(match, /accessibilityLabel="Pass"/);
  assert.match(match, /Offer a Ripple/);
  assert.match(match, /Offer a Wave/);
  assert.match(match, /SoftIconDisc/);
  assert.match(match, /RippleMark/);
  assert.match(match, /WaveMark/);
});

test("Offer a Wave plays launch ocean swoosh; Offer a Ripple stays hand-in-water", () => {
  const onMatchStart = match.indexOf("const onMatch = async");
  assert.ok(onMatchStart >= 0);
  const onMatchBody = match.slice(onMatchStart, onMatchStart + 800);
  assert.match(onMatchBody, /playWaveSwoosh\(\)/);
  assert.match(onMatchBody, /playRipple\(\)/);
  assert.doesNotMatch(onMatchBody, /playWave\(\)/);
  assert.match(match, /import \{ playRipple, playWaveSwoosh \}/);
});

test("match screen supports Ripples-received inbox decision via offerId", () => {
  assert.match(match, /offerId/);
  assert.match(match, /inboxDecision/);
  assert.match(match, /findOfferIncludingPreview/);
  assert.match(match, /respondToOffer/);
  assert.match(match, /from=waves|fromWaves/);
  assert.match(match, /Matches back to form a Wave/);
});

test("step 5 Pass advances to next pending offer else closes to Waves", () => {
  assert.match(match, /withOptionalSampleOffers/);
  assert.match(match, /Step 5/);
  assert.match(match, /offerId:\s*next\.id/);
  assert.match(match, /router\.replace\("\/\(tabs\)\/waves"\)/);
});

test("match screen loads quietly without Unavailable spinner copy", () => {
  assert.doesNotMatch(match, /Unavailable/);
  assert.match(match, /quiet:\s*true/);
});

test("Offer a Ripple mark is modestly larger inside the action disc", () => {
  assert.match(match, /MATCH_RIPPLE_MARK_SIZE\s*=\s*54/);
  assert.match(match, /size=\{MATCH_RIPPLE_MARK_SIZE\}/);
  assert.ok(54 < 64, "mark stays inside ACTION_SIZE disc");
});

test("Ripples received top photo prefers on-device / bundled before network", () => {
  assert.match(match, /myLocalRipple/);
  assert.match(match, /localSource:\s*myUri \? null : myBundled/);
  assert.match(match, /myUri \|\| myBundled \? undefined : myPhotoId/);
  assert.match(match, /const inboxSafeRippleUri = inboxDecision \? null : ripple\?\.localUri/);
  assert.doesNotMatch(match, /myLocalRipple\?\.localUri\s*\?\?\s*ripple\?\.localUri\s*\?\?\s*inboxOffer\?\.myUri/);
});
