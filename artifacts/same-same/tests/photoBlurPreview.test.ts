/**
 * MSD-26: opt-in blurred deck-preview + overlap hold on Match, Wave load,
 * and Ripples received only. Pass behaviour, stuck-blur safety, share full-res,
 * no-preview fallback, Wave splash/music, and invite delay stay put.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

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
import { PHOTO_HOLD_REVEAL_MS, shouldForceRevealHold } from "../core/photoReveal";
import { motion } from "../theme";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");

const DISPLAY =
  "https://pub-3a1b018107ce45e59f0b7de33b8f4f04.r2.dev/photos/11111111-1111-4111-8111-111111111111/display";
const PREVIEW =
  "https://pub-3a1b018107ce45e59f0b7de33b8f4f04.r2.dev/photos/11111111-1111-4111-8111-111111111111/deck-preview";

test("Match Pass path stays simple — no morph / finding copy timings introduced", () => {
  // This tip has no MATCH_PASS_MORPH_MS morph; Pass advances the deck or dismisses inbox.
  const match = readFileSync(path.join(root, "app/match.tsx"), "utf8");
  assert.doesNotMatch(match, /MATCH_PASS_MORPH_MS|MATCH_PASS_SHARPEN_MS|MATCH_PASS_FINDING/);
  assert.doesNotMatch(match, /onSoftReady|Finding another moment/);
  assert.match(match, /const onPass = async/);
  assert.match(match, /accessibilityLabel="Pass"/);
  // Pass still uses the same SoftIconDisc chrome; blurPreview is opt-in only.
  assert.match(match, /blurPreview:\s*true/);
  assert.equal(PHOTO_BLUR_IN_MS, 1500);
});

test("MSD-14 stuck-blur-after-Pass / S25 reopen safety stays wired", () => {
  const photo = readFileSync(path.join(root, "components/Photo.tsx"), "utf8");
  assert.match(photo, /stuck blurred after the first Pass/);
  assert.match(photo, /remainingHoldAfterLoadMs/);
  assert.match(photo, /onLoadEnd=\{beginSharpen\}/);
  assert.match(photo, /shouldForceRevealHold/);
  assert.match(photo, /PHOTO_HOLD_REVEAL_MS/);
  assert.equal(PHOTO_HOLD_REVEAL_MS, 1500);
  assert.equal(
    shouldForceRevealHold({ holding: true, revealed: false, elapsedMs: 1500 }),
    true,
  );
  assert.equal(
    shouldForceRevealHold({ holding: true, revealed: true, elapsedMs: 1500 }),
    false,
  );

  const wave = readFileSync(path.join(root, "app/wave/[id].tsx"), "utf8");
  assert.match(wave, /if \(reduced\) \{/);
  assert.match(wave, /finish\(\)/);
  assert.match(wave, /playWaveSwoosh/);
});

test("share capture uses the display uri, never deck-preview", () => {
  assert.equal(uriForShareCapture(DISPLAY), DISPLAY);
  assert.equal(uriForShareCapture(PREVIEW), null);
  assert.equal(uriForShareCapture("file:///tmp/full.jpg"), "file:///tmp/full.jpg");
  assert.equal(uriForShareCapture(null), null);
  assert.equal(isDeckPreviewUri(PREVIEW), true);
  assert.equal(isDeckPreviewUri(DISPLAY), false);

  // This tip has no Discover share card — guard that Wave/Match never feed
  // deck-preview as the primary photo uri.
  const wave = readFileSync(path.join(root, "app/wave/[id].tsx"), "utf8");
  assert.doesNotMatch(wave, /uri:\s*deckPreviewUrlFromDisplay|uri:\s*.*deck-preview/);
  const match = readFileSync(path.join(root, "app/match.tsx"), "utf8");
  assert.doesNotMatch(match, /uri:\s*deckPreviewUrlFromDisplay|uri:\s*.*deck-preview/);
  const account = readFileSync(path.join(root, "app/account.tsx"), "utf8");
  assert.doesNotMatch(account, /blurPreview|deckPreviewUrlFromDisplay/);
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
  // Samples / local / stock — no deck-preview key → today's behaviour.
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
});

test("overlap timer is max(download, hold), never the sum", () => {
  assert.equal(PHOTO_BLUR_PREVIEW_HOLD_MS, 1500);
  assert.equal(PHOTO_PREVIEW_CROSSFADE_MS, 220);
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
  assert.match(match, /blurPreview:\s*true/);
  const wave = readFileSync(path.join(root, "app/wave/[id].tsx"), "utf8");
  assert.match(wave, /blurPreview:\s*true/);
  const received = readFileSync(path.join(root, "components/WaveReceived.tsx"), "utf8");
  assert.match(received, /blurPreview:\s*true/);
  const waves = readFileSync(path.join(root, "app/(tabs)/waves.tsx"), "utf8");
  // Ripples received enables blurPreview; Waves section call sites do not pass it.
  const ripplesBlock = waves.slice(
    waves.indexOf('accessibilityLabel="Ripples received"'),
    waves.indexOf('accessibilityLabel="Waves section"'),
  );
  assert.match(ripplesBlock, /blurPreview/);
  const mutualMap = waves.slice(waves.indexOf("mutualWaves.map"), waves.indexOf("function PairThumb"));
  assert.doesNotMatch(mutualMap, /blurPreview/);
});

test("Wave splash and music order stay on motion timers (invite delay not introduced)", () => {
  const wave = readFileSync(path.join(root, "app/wave/[id].tsx"), "utf8");
  assert.match(wave, /playWaveSwoosh/);
  assert.match(wave, /setPhase\("splash"\)/);
  assert.match(wave, /motion\.waveSplash/);
  assert.match(wave, /motion\.waveSharpen/);
  assert.match(wave, /playClip/);
  // Music starts after build-up + splash + 200ms — not gated on photo load.
  assert.match(
    wave,
    /Math\.min\(motion\.waveBuildUp,\s*1600\)\s*\+\s*motion\.waveSplash\s*\+\s*200/,
  );
  assert.match(
    wave,
    /Math\.min\(motion\.waveBuildUp,\s*1600\)\s*\+\s*motion\.waveSplash\s*\+\s*motion\.waveSharpen/,
  );
  assert.ok(motion.waveSharpen > 0);
  // This tip has no post-ceremony invite prompt — do not introduce one here.
  assert.doesNotMatch(wave, /INVITE_FRIEND|inviteFriend|Invite a friend/i);
});

test("Ripples-received opt-in only; unanswered empty state and tap-to-open unchanged", () => {
  const waves = readFileSync(path.join(root, "app/(tabs)/waves.tsx"), "utf8");
  assert.match(waves, /No Ripples received/);
  assert.match(waves, /When someone matches their moment to one of yours, it lands here/);
  assert.match(waves, /accessibilityLabel="Open their moment"/);
  assert.match(waves, /openOffer\(offer\)/);
  // Pair thumbs still accept bundled sample sources (no deck-preview).
  assert.match(waves, /mineBundled/);
  assert.match(waves, /theirBundled/);
});
