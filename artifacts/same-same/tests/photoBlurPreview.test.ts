/**
 * Blurred deck-preview is opt-in. Pass timings, stuck-blur-after-Pass,
 * share capture, no-preview fallback, overlap (max not sum), Wave splash
 * music, and the invite delay stay put.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { TEST_PHOTO_META } from "../assets/test-photos/fixtures";
import {
  INVITE_FRIEND_POST_CEREMONY_DELAY_MS,
} from "../core/inviteFriend";
import {
  MATCH_CANDIDATE_RESOLVE_MS,
  MATCH_PASS_MORPH_MS,
  MATCH_PASS_SHARPEN_MS,
  MATCH_PREVIEW_CROSSFADE_MS,
} from "../core/matchPassTransition";
import { MATCH_TARGET_BLUR_TO_CLEAR_MS } from "../core/matchRegressionBaseline";
import { PHOTO_BLUR_IN_MS } from "../core/photoBlurIn";
import {
  PHOTO_BLUR_PREVIEW_HOLD_MS,
  PHOTO_PREVIEW_CROSSFADE_MS,
  deckPreviewUrlFromDisplay,
  isDeckPreviewUri,
  overlapSharpenWaitMs,
  remainingHoldAfterLoadMs,
  uriForShareCapture,
} from "../core/photoBlurPreview";
import {
  PREVIEW_OFFER_SPECS,
  previewOfferIsSinglePhoto,
} from "../core/sampleOffers";
import { KINSHIP_SPLASH_HOLD_MS } from "../core/waveKinship";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");

const DISPLAY =
  "https://pub-3a1b018107ce45e59f0b7de33b8f4f04.r2.dev/photos/11111111-1111-4111-8111-111111111111/display";
const PREVIEW =
  "https://pub-3a1b018107ce45e59f0b7de33b8f4f04.r2.dev/photos/11111111-1111-4111-8111-111111111111/deck-preview";

test("Pass morph and sharpen timings; no status copy in Match", () => {
  assert.equal(MATCH_CANDIDATE_RESOLVE_MS, MATCH_TARGET_BLUR_TO_CLEAR_MS);
  assert.equal(MATCH_PASS_SHARPEN_MS, 1000);
  assert.ok(MATCH_PASS_MORPH_MS >= 200);
  assert.ok(MATCH_PREVIEW_CROSSFADE_MS >= 200 && MATCH_PREVIEW_CROSSFADE_MS <= 500);
  assert.equal(PHOTO_BLUR_IN_MS, 1500);
  assert.ok(MATCH_PASS_SHARPEN_MS <= PHOTO_BLUR_IN_MS);

  const match = readFileSync(path.join(root, "app/match.tsx"), "utf8");
  assert.doesNotMatch(match, /Finding another moment/);
  assert.match(match, /blurInHoldMs: MATCH_CANDIDATE_RESOLVE_MS/);
  const incomingAt = match.indexOf("if (opts.incoming)");
  assert.ok(incomingAt >= 0);
  const incoming = match.slice(incomingAt, incomingAt + 500);
  assert.match(incoming, /blurPreview: true/);
  assert.doesNotMatch(incoming, /blurPreview: false/);
  const holdAt = match.indexOf("if (opts.holdBlur)");
  assert.match(match, /opts\.holdBlur[\s\S]*matchCandidateBlurHoldSide/);
  const hold = match.slice(holdAt, incomingAt);
  assert.match(hold, /MATCH_PASS_BLUR_RADIUS/);
});

test("MSD-14 stuck blur after Pass and S25 reopen stay wired", () => {
  const photo = readFileSync(path.join(root, "components/Photo.tsx"), "utf8");
  assert.match(photo, /stuck blurred after the first Pass/);
  assert.match(photo, /setBlurElapsed\(holdMs\)/);
  assert.match(photo, /\[blurIn, holdMs\]/);
  assert.match(photo, /motionPref\.reduced/);
  assert.match(photo, /onLoadEnd=\{beginSharpen\}/);

  const wave = readFileSync(path.join(root, "app/wave/[id].tsx"), "utf8");
  assert.match(wave, /shouldDeferWaveCeremony/);
  assert.match(wave, /if \(reduced\) \{/);
  assert.match(wave, /finish\(\)/);
  assert.match(wave, /shouldPlayWaveCeremonyAudio|playWaveSwoosh/);
});

test("share capture uses the display uri, never deck-preview", () => {
  assert.equal(uriForShareCapture(DISPLAY), DISPLAY);
  assert.equal(uriForShareCapture(PREVIEW), null);
  assert.equal(uriForShareCapture("file:///tmp/full.jpg"), "file:///tmp/full.jpg");
  assert.equal(uriForShareCapture(null), null);
  assert.equal(isDeckPreviewUri(PREVIEW), true);
  assert.equal(isDeckPreviewUri(DISPLAY), false);

  const card = readFileSync(path.join(root, "components/DiscoverShareCard.tsx"), "utf8");
  assert.match(card, /href=\{\{ uri \}\}/);
  assert.doesNotMatch(card, /deck-preview|deckPreviewUrlFromDisplay|blurPreview/);
  const device = readFileSync(path.join(root, "device/discoverShare.ts"), "utf8");
  assert.match(device, /captureRef/);
  assert.match(device, /format:\s*"png"/);
  assert.doesNotMatch(device, /deck-preview/);

  const wave = readFileSync(path.join(root, "app/wave/[id].tsx"), "utf8");
  assert.match(wave, /shareDiscoverCard/);
  assert.match(wave, /DiscoverShareCard/);
  assert.doesNotMatch(
    wave.slice(wave.indexOf("function WaveScreen") >= 0 ? wave.indexOf("onShareDiscover") : 0),
    /deckPreviewUrlFromDisplay/,
  );
});

test("no preview URL falls back; public display and image stream derive deck-preview", () => {
  assert.equal(deckPreviewUrlFromDisplay(DISPLAY), PREVIEW);
  assert.equal(
    deckPreviewUrlFromDisplay(
      "https://samewave.onrender.com/api/photos/11111111-1111-4111-8111-111111111111/image",
    ),
    PREVIEW,
  );
  assert.equal(
    deckPreviewUrlFromDisplay("/api/photos/11111111-1111-4111-8111-111111111111/image?w=960"),
    PREVIEW,
  );
  assert.equal(
    deckPreviewUrlFromDisplay(null, "11111111-1111-4111-8111-111111111111"),
    PREVIEW,
  );
  assert.equal(deckPreviewUrlFromDisplay("file:///photo.jpg", "11111111-1111-4111-8111-111111111111"), null);
  assert.equal(deckPreviewUrlFromDisplay("data:image/jpeg;base64,aaaa"), null);
  assert.equal(deckPreviewUrlFromDisplay("https://images.unsplash.com/photo-1"), null);
  assert.equal(deckPreviewUrlFromDisplay("/api/photos/test_sample_01/image"), null);
  assert.equal(deckPreviewUrlFromDisplay(null, "test_sample_01"), null);

  const photo = readFileSync(path.join(root, "components/Photo.tsx"), "utf8");
  assert.match(photo, /blurPreview = false/);
  assert.match(photo, /deckPreviewUrlFromDisplay/);
  const map = readFileSync(path.join(root, "components/WorldMap.tsx"), "utf8");
  assert.doesNotMatch(map, /blurPreview/);
  const account = readFileSync(path.join(root, "app/account.tsx"), "utf8");
  assert.doesNotMatch(account, /blurPreview/);
});

test("overlap timer is max(download, hold), never the sum", () => {
  assert.equal(overlapSharpenWaitMs({ downloadMs: 400, holdMs: 1500 }), 1500);
  assert.equal(overlapSharpenWaitMs({ downloadMs: 2000, holdMs: 1500 }), 2000);
  assert.equal(overlapSharpenWaitMs({ downloadMs: 1500, holdMs: 1500 }), 1500);
  assert.notEqual(overlapSharpenWaitMs({ downloadMs: 2000, holdMs: 1500 }), 3500);
  assert.equal(remainingHoldAfterLoadMs({ elapsedSinceOpenMs: 400, holdMs: 1500 }), 1100);
  assert.equal(remainingHoldAfterLoadMs({ elapsedSinceOpenMs: 2000, holdMs: 1500 }), 0);
  assert.equal(overlapSharpenWaitMs({ downloadMs: 100 }), Math.max(100, PHOTO_BLUR_IN_MS));

  const photo = readFileSync(path.join(root, "components/Photo.tsx"), "utf8");
  assert.match(photo, /remainingHoldAfterLoadMs/);
  assert.match(photo, /openedAtRef/);
  const match = readFileSync(path.join(root, "app/match.tsx"), "utf8");
  assert.match(match, /blurPreview: true/);
  assert.match(match, /blurPreview: Boolean\(offerId\)/);
  const wave = readFileSync(path.join(root, "app/wave/[id].tsx"), "utf8");
  assert.match(wave, /blurPreview: true/);
});

test("Wave splash and music order stay ahead of the invite delay", () => {
  assert.equal(KINSHIP_SPLASH_HOLD_MS, 3500);
  assert.equal(INVITE_FRIEND_POST_CEREMONY_DELAY_MS, 3000);
  const wave = readFileSync(path.join(root, "app/wave/[id].tsx"), "utf8");
  const ceremony = wave.slice(wave.indexOf('setPhase("splash")'));
  const swooshAt = ceremony.indexOf("void playWaveSwoosh()");
  const musicAt = ceremony.indexOf("startCeremonyFeelingSongs(wave)");
  assert.ok(swooshAt >= 0 && musicAt > swooshAt);
  assert.match(wave, /splashStartMs \+ splashTotalMs \+ 200/);
  assert.match(wave, /Animated\.delay\(KINSHIP_SPLASH_HOLD_MS\)/);
  // Invite is a later effect: only after phase "done", then the 3s delay.
  const inviteEffect = wave.slice(wave.indexOf("After reveal + music start finish"));
  assert.match(inviteEffect, /if \(phase !== "done"\) return;/);
  assert.match(inviteEffect, /INVITE_FRIEND_POST_CEREMONY_DELAY_MS/);
  assert.doesNotMatch(inviteEffect.slice(0, 900), /playWaveSwoosh|blurPreview/);
});

test("preview samples cover GB IE AU IN, one single-photo ripple, and a Wave pair", () => {
  const codes = new Set(TEST_PHOTO_META.map((m) => m.countryCode));
  for (const code of ["GB", "IE", "AU", "IN"]) {
    assert.ok(codes.has(code), code);
  }
  const topics = new Set(TEST_PHOTO_META.map((m) => m.theme));
  const feelings = new Set(TEST_PHOTO_META.map((m) => m.emotion));
  assert.ok(topics.size >= 8);
  assert.ok(feelings.size >= 5);
  const singles = PREVIEW_OFFER_SPECS.filter((s) => s.singlePhoto);
  assert.equal(singles.length, 1);
  assert.equal(previewOfferIsSinglePhoto(singles[0]!.id), true);
  assert.equal(previewOfferIsSinglePhoto(PREVIEW_OFFER_SPECS[0]!.id), false);
  assert.ok(PREVIEW_OFFER_SPECS[0]!.waveId.startsWith("test_wave_"));
  const waves = readFileSync(path.join(root, "app/(tabs)/waves.tsx"), "utf8");
  assert.match(waves, /isPreviewSinglePhotoOffer/);
  assert.match(waves, /SinglePhotoTile/);
  assert.match(waves, /Make a wave, single photo/);
});
