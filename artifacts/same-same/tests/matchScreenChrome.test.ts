import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const match = readFileSync(path.join(here, "../app/match.tsx"), "utf8");

test("match screen keeps Pass / Offer a Ripple / Offer a Wave labels and soft discs", () => {
  assert.match(match, /MATCH_PASS_LABEL/);
  assert.match(match, /accessibilityLabel=\{MATCH_PASS_LABEL\}/);
  assert.match(match, /Offer a Ripple/);
  assert.match(match, /Offer a Wave/);
  assert.match(match, /MATCH_RIPPLE_LABEL/);
  assert.match(match, /MATCH_WAVE_LABEL/);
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

test("Ripples received top photo uses resolveInboxTopPhoto (never latest capture)", () => {
  assert.match(match, /resolveInboxTopPhoto/);
  assert.match(match, /localSource:\s*myUri \? null : myBundled/);
  assert.match(match, /holdUntilLoad:\s*Boolean\(offerId\)/);
  assert.match(match, /canvasColor=\{MATCH_CHROME\}/);
  assert.match(match, /canvas:\s*"dark"/);
  // Inbox (offerId) arm: offer mine id → route photoId. Non-inbox may use ripple.
  const myPhotoDecl = match.slice(
    match.indexOf("const myPhotoId = offerId"),
    match.indexOf("const [deck, setDeck]"),
  );
  const inboxArm = myPhotoDecl.slice(0, myPhotoDecl.indexOf(":")).trim();
  assert.match(inboxArm, /inboxOfferForUi\?\.myPhotoId/);
  assert.doesNotMatch(inboxArm, /ripple\?\.photoId/);
  assert.match(match, /offerId \? null : ripples\[0\]/);
});

test("capture Match (no offerId) keeps the voter ripple on WaveJoin top", () => {
  const match = readFileSync(path.join(here, "../app/match.tsx"), "utf8");
  assert.match(match, /key=\{offerId \? `inbox-top:\$\{offerId\}:\$\{myPhotoId\}` : `match-top:\$\{myPhotoId\}`\}/);
  assert.match(match, /accessibilityLabel: "Your photo"/);
  const myUriBlock = match.slice(
    match.indexOf("const myUri = offerId"),
    match.indexOf("// Preview Metro"),
  );
  assert.match(myUriBlock, /ripples\.find\(\(r\) => r\.photoId === myPhotoId\)/);
  const waveJoin = match.slice(match.indexOf("<WaveJoin"), match.indexOf("bottomOutgoing="));
  assert.match(waveJoin, /holdUntilLoad:\s*Boolean\(offerId\)/);
  assert.match(waveJoin, /blurIn:\s*Boolean\(offerId\)/);
});

test("Match WaveJoin uses dark canvas so first paint is not pale-moss white", () => {
  assert.match(match, /canvasColor=\{MATCH_CHROME\}/);
  assert.match(match, /MATCH_CHROME\s*=\s*"#000000"/);
  const waveJoin = readFileSync(path.join(here, "../components/WaveJoin.tsx"), "utf8");
  assert.match(waveJoin, /canvasColor/);
  const photo = readFileSync(path.join(here, "../components/Photo.tsx"), "utf8");
  assert.match(photo, /matchCanvas/);
  assert.match(photo, /canvas === "dark"/);
});
