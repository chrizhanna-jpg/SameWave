import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { offerFromCard, waveFromCard } from "../backend/http";
import {
  findOfferIncludingPreview,
  inboxOfferTheirThumbSource,
  isPreviewOfferId,
  peekPreviewOfferResolution,
  PREVIEW_OFFER_MY_PHOTO_ID,
  PREVIEW_OFFER_SPECS,
  PREVIEW_OFFER_THEIR_PHOTO_ID,
  PREVIEW_OFFER_WAVE_ID,
  previewWaveAfterAccept,
  previewWaveIdForOffer,
  resetPreviewOfferResolution,
  resolvePreviewOffer,
  withOptionalSampleOffers,
} from "../core/sampleOffers";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");
const samplesOn = process.env.EXPO_PUBLIC_TEST_PHOTOS === "1";

test("offerFromCard keeps both photo uris, feeling, topic and country for the inbox", () => {
  const offer = offerFromCard({
    id: "e1",
    createdAt: "2026-11-20T12:00:00Z",
    theme: "coffee",
    mine: { id: "mine", uri: "https://example.com/mine.jpg" },
    theirs: {
      id: "theirs",
      uri: "https://example.com/p.jpg",
      emotion: "joy",
      theme: "coffee",
      captureCountryCode: "FR",
    },
  });
  assert.ok(offer);
  assert.equal(offer!.myUri, "https://example.com/mine.jpg");
  assert.equal(offer!.theirEmotion, "joy");
  assert.equal(offer!.theirTopic, "coffee");
  assert.equal(offer!.theirCountryCode, "FR");
  assert.equal(offer!.theirUri, "https://example.com/p.jpg");
});

test("waveFromCard keeps both mine and theirs uris from API-shaped https cards", () => {
  const wave = waveFromCard({
    id: "echo-99",
    mutualAt: "2026-11-20T15:00:00Z",
    mine: {
      id: "photo-mine",
      uri: "https://cdn.example.com/api/photos/photo-mine/image",
      theme: "mountains",
      emotion: "calm",
      captureCountryCode: "GB",
      capturedAt: "2026-06-15T12:00:00Z",
    },
    theirs: {
      id: "photo-theirs",
      uri: "/api/photos/photo-theirs/image",
      theme: "coffee",
      emotion: "joy",
      captureCountryCode: "FR",
      capturedAt: "2026-06-15T12:00:45Z",
    },
  });
  assert.ok(wave);
  assert.equal(wave!.id, "echo-99");
  assert.equal(wave!.mine.photoId, "photo-mine");
  assert.equal(wave!.theirs.photoId, "photo-theirs");
  assert.equal(wave!.mine.uri, "https://cdn.example.com/api/photos/photo-mine/image");
  assert.equal(wave!.theirs.uri, "/api/photos/photo-theirs/image");
  assert.equal(wave!.mine.emotion, "calm");
  assert.equal(wave!.theirs.theme, "coffee");
  // Inbox PairStackTile reads both sides for the stacked pair thumbs.
  assert.ok(wave!.mine.uri && wave!.theirs.uri);
});

test("preview sample offers are gated, multi-pair, and use fixture photo ids", () => {
  resetPreviewOfferResolution();
  const seeded = withOptionalSampleOffers([], { useSampleData: true });
  if (samplesOn) {
    assert.equal(seeded.length, PREVIEW_OFFER_SPECS.length);
    assert.equal(seeded[0]!.id, "preview-inbox-offer-1");
    assert.equal(seeded[0]!.myPhotoId, PREVIEW_OFFER_MY_PHOTO_ID);
    assert.equal(seeded[0]!.theirPhotoId, PREVIEW_OFFER_THEIR_PHOTO_ID);
    assert.ok(seeded[0]!.theirEmotion);
    assert.ok(seeded[0]!.theirTopic);
    assert.ok(seeded[0]!.theirCountryCode);
    assert.ok(inboxOfferTheirThumbSource(seeded[0]!), "preview offer needs their moment thumb");
    assert.ok(findOfferIncludingPreview([], "preview-inbox-offer-1"));
    assert.deepEqual(withOptionalSampleOffers([], { useSampleData: false }), []);
    // Every Make a wave side uses a unique fixture photo — no repeated JPEG.
    const photoIds = PREVIEW_OFFER_SPECS.flatMap((s) => [s.minePhotoId, s.theirPhotoId]);
    assert.equal(new Set(photoIds).size, photoIds.length);
  } else {
    assert.deepEqual(seeded, []);
  }
  assert.equal(isPreviewOfferId("preview-inbox-offer-1"), true);
  assert.equal(isPreviewOfferId("live"), false);
});

test("preview match-back resolves one offer and yields its sample Wave", () => {
  resetPreviewOfferResolution();
  const offerId = "preview-inbox-offer-1";
  if (!samplesOn) {
    assert.equal(previewWaveAfterAccept(offerId), null);
    return;
  }
  assert.equal(
    withOptionalSampleOffers([], { useSampleData: true }).length,
    PREVIEW_OFFER_SPECS.length,
  );
  resolvePreviewOffer(offerId, "accepted");
  assert.equal(peekPreviewOfferResolution(offerId), "accepted");
  const remaining = withOptionalSampleOffers([], { useSampleData: true });
  assert.equal(remaining.length, PREVIEW_OFFER_SPECS.length - 1);
  assert.ok(!remaining.some((o) => o.id === offerId));
  const wave = previewWaveAfterAccept(offerId);
  assert.ok(wave);
  assert.equal(wave!.id, PREVIEW_OFFER_WAVE_ID);
  assert.equal(wave!.id, previewWaveIdForOffer(offerId));
  assert.equal(wave!.mine.photoId, PREVIEW_OFFER_MY_PHOTO_ID);
  assert.equal(wave!.theirs.photoId, PREVIEW_OFFER_THEIR_PHOTO_ID);
  resetPreviewOfferResolution();
});

test("Wave inbox has no card actions; pending tap opens Match Offer a Wave / Pass", () => {
  const waves = readFileSync(path.join(root, "app/(tabs)/waves.tsx"), "utf8");
  assert.doesNotMatch(waves, /Wave back/);
  assert.doesNotMatch(waves, /label="Dismiss"/);
  assert.doesNotMatch(waves, /respondToOffer/);
  assert.doesNotMatch(waves, /onWaveBack|onDismiss/);
  assert.match(waves, /Making Waves/);
  assert.match(waves, /titleMain="Waves"/);
  assert.match(waves, /makeWaveTitle|Making Waves \(\$\{/);
  assert.match(waves, /rippleWord/);
  assert.match(waves, /makeWaveCount === 1 \? "ripple" : "ripples"/);
  assert.match(waves, /Making Waves \(\$\{makeWaveCount\} \$\{rippleWord\} received\)/);
  assert.match(waves, /titleMeta=\{`\(\$\{makeWaveCount\} \$\{rippleWord\} received\)`\}/);
  // Heading counts = badge parts (pending Ripples + unseen caught), not list lengths.
  assert.match(
    waves,
    /makeWaveCount = withOptionalSampleOffers\(offers,\s*\{\s*useSampleData,\s*\}\)\.length/,
  );
  assert.match(waves, /wavesCaughtCount = newWaves\.length/);
  assert.doesNotMatch(waves, /makeWaveCount = ripplesReceived\.length/);
  assert.doesNotMatch(waves, /wavesCaughtCount = caughtItems\.length/);
  assert.match(waves, /Nothing to make a wave yet|Checking for moments/);
  assert.match(waves, /No Waves caught yet/);
  assert.match(waves, /When someone waved on your Ripple, your moments stay here\./);
  assert.doesNotMatch(waves, /either of you waves/);
  assert.doesNotMatch(waves, /You waved/);
  assert.doesNotMatch(waves, /listYouWaved|recordYouWaved|you_waved/);
  assert.match(waves, /buildWavesCaught/);
  assert.doesNotMatch(waves, /armSampleTheyWavedInCaught/);
  assert.doesNotMatch(waves, /Ripples received/);
  assert.doesNotMatch(waves, /Moments people matched to yours/);
  assert.doesNotMatch(waves, /Moments where they matched back/);
  // Icon-style stacked pair tiles; no card captions / meta.
  assert.match(waves, /PairStackTile/);
  assert.match(waves, /Matched photo pair/);
  assert.match(waves, /orderPair/);
  // Subtle trailing scroll hint (fade + chevron) while more tiles remain.
  assert.match(waves, /scrollHint|SCROLL_HINT/);
  assert.match(waves, /contentFit="cover"/);
  assert.match(waves, /gap: space\.sm/);
  // Pair thumbs size from PairRow onLayout; tablet-only TILE_MAX_TABLET.
  assert.match(waves, /PairTileSizeContext|TILE_MIN/);
  assert.match(waves, /setTileSize/);
  assert.match(waves, /TILE_MAX_TABLET/);
  assert.match(waves, /TABLET_MIN_WIDTH/);
  assert.doesNotMatch(waves, /\bTILE_MAX\b/);
  assert.match(waves, /inboxOfferTheirThumbSource/);
  assert.match(waves, /inboxOfferMyThumbSource/);
  // You on top: own photo first on every pair tile (not chrono order).
  assert.match(waves, /You on top|phone owner's photo first/);
  assert.match(waves, /return \[mine, theirs\]/);
  assert.match(waves, /label="Your photo"/);
  assert.match(waves, /label="Their photo"/);
  assert.doesNotMatch(waves, /label="Earlier photo"/);
  assert.doesNotMatch(waves, /label="Later photo"/);
  assert.doesNotMatch(waves, /PhotoMetaChip/);
  assert.doesNotMatch(waves, /Matched their moment to yours/);
  assert.doesNotMatch(waves, /They matched back/);
  assert.match(waves, /Open their moment|They waved pair|Make a wave pair|Mutual pair/);
  assert.doesNotMatch(waves, /\bInbox\b/);
  assert.doesNotMatch(waves, /Your Waves/);
  // Even half/half sections — bottom heading is "Waves" (not a top screen title).
  assert.doesNotMatch(waves, /headingFrost/);
  assert.match(waves, /styles\.half/);
  // Section heading boxes span the full content width.
  assert.match(waves, /alignSelf:\s*"stretch"/);
  assert.match(waves, /marginHorizontal:\s*ROW_INSET/);
  // Shared mark column: RippleMark on Making Waves, WaveMark on Waves.
  assert.match(waves, /HEADING_WAVE_MARK_W/);
  assert.match(waves, /HEADING_RIPPLE_MARK_SIZE/);
  assert.match(waves, /titleMain="Making Waves"[\s\S]*?mark="ripple"/);
  assert.match(waves, /titleMain="Waves"[\s\S]*?mark="wave"/);
  assert.match(waves, /logoMark[\s\S]*?flexShrink:\s*0/);
  assert.match(waves, /textAlign:\s*"left"/);
  assert.match(waves, /<WaveMark\s+width=\{HEADING_WAVE_MARK_W\}\s*\/>/);
  assert.match(waves, /<RippleMark[\s\S]*?size=\{HEADING_RIPPLE_MARK_SIZE\}/);
  assert.match(waves, /purgePreviewOnlyWaves/);
  assert.match(waves, /stripPreviewOnlyWaves/);
  // Waves titles: measured one-line fit + native adjustsFontSizeToFit safety.
  assert.match(waves, /fitHeadingSize/);
  assert.match(waves, /SECTION_HEADING_FIT_SAMPLE/);
  assert.match(waves, /SECTION_HEADING_MAX_SIZE\s*=\s*23/);
  assert.match(waves, /SECTION_HEADING_MIN_SIZE\s*=\s*12/);
  assert.match(waves, /SECTION_HEADING_CHAR_ADVANCE\s*=\s*0\.52/);
  assert.match(waves, /SECTION_HEADING_FIT_SLACK_PX/);
  assert.match(waves, /fitSample=\{headingFitSample\}/);
  assert.match(waves, /SECTION_HEADING_TONE/);
  assert.match(waves, /numberOfLines=\{1\}/);
  assert.match(waves, /adjustsFontSizeToFit/);
  assert.match(waves, /ellipsizeMode="clip"/);
  assert.match(waves, /textAlign:\s*"left"/);
  assert.match(waves, /fontFamily:\s*font\.bold/);
  assert.match(waves, /fontWeight:\s*"700"/);
  assert.match(waves, /titleMain="Making Waves"/);
  assert.doesNotMatch(waves, /tintColor=\{colors\.softAccent\}/);
  // Section help beside both headings (empty + populated).
  assert.match(waves, /About Making Waves/);
  assert.match(waves, /About Waves/);
  assert.match(waves, /MAKE_A_WAVE_HELP_BODY|When someone sends you a ripple/);
  assert.match(waves, /WAVES_CAUGHT_HELP_BODY|waves you’ve already made/);
  assert.match(waves, /setSectionHelp|SectionHelpModal/);
  // Pending → Match decision (not WaveJoin shortcut).
  assert.match(waves, /pathname:\s*"\/match"/);
  assert.match(waves, /stage:\s*"wave"/);
  assert.match(waves, /stripUiShotOfferPad/);
  assert.match(waves, /offerId/);
  assert.match(waves, /from:\s*"waves"/);
  assert.doesNotMatch(waves, /PREVIEW_OFFER_WAVE_ID/);
  // Sample data toggle gates fixtures (never force-seed when live empty alone).
  assert.match(waves, /useSampleData/);
  assert.match(waves, /withOptionalSampleWaves/);
  assert.match(waves, /withOptionalSampleOffers/);
  // Preview samples stay visible even when persisted Waves reuse fixture photo ids.
  assert.match(waves, /isPreviewOfferId\(offer\.id\)\)\s*return true/);
  // Sample Make-a-wave taps open Match — never Wave splash via findWaveByPhotos.
  assert.match(waves, /Preview sample Ripples must open Match/);
  assert.match(waves, /if \(!isPreviewOfferId\(offer\.id\)\)/);
  // Calm canvas: tiled wave mark pattern (no photo scene); Frost panels kept for AA.
  assert.match(waves, /mark="wave"/);
  assert.match(waves, /mark="ripple"/);
  assert.match(waves, /scene="none"/);
  assert.match(waves, /titleMain="Making Waves"/);
  assert.match(waves, /titleMain="Waves"/);
  assert.match(waves, /mainColor:\s*colors\.textPrimary/);
  assert.match(waves, /metaColor:\s*colors\.waveHeading/);
  assert.match(waves, /readableFill/);
  assert.match(waves, /colors\.surface/);
  assert.match(waves, /intensity=\{7[28]\}|intensity=\{68\}/);
  // Horizontal strips replace the old height-capped vertical list.
  assert.doesNotMatch(waves, /makeWaveListMax|MAKE_WAVE_LIST_MAX/);
  assert.match(waves, /horizontal/);
  assert.match(waves, /ScrollView/);
  assert.doesNotMatch(waves, /sceneFor\.home/);
  assert.doesNotMatch(waves, /tone="moon"/);

  const match = readFileSync(path.join(root, "app/match.tsx"), "utf8");
  assert.match(match, /offerId/);
  assert.match(match, /inboxDecision/);
  assert.match(match, /respondToOffer/);
  assert.match(match, /accessibilityLabel="Pass"/);
  assert.match(match, /Offer a Wave/);
  assert.match(match, /Matches back to form a Wave/);
  assert.match(match, /previewWaveIdForOffer/);
  assert.match(match, /withOptionalSampleOffers|useSamplePhotos:\s*samplesOn/);
  // Accept must not collapse into capture empty Match (sticky + skip deck).
  assert.match(match, /resolveStickyInboxOffer|isInboxDecisionRoute/);
  assert.match(match, /shouldSkipMatchCandidateFetch/);
  assert.match(match, /waveIdAfterInboxAccept/);
  // Step 5 ✕: next pending ripple, else close to Waves.
  assert.match(match, /withOptionalSampleOffers/);
  assert.match(match, /Step 5/);
  assert.match(match, /remaining\[0\]|const next = remaining/);
  assert.match(match, /offerId:\s*next\.id/);
  assert.match(match, /router\.replace\("\/\(tabs\)\/waves"\)/);

  // Mutual Waves: card tap → full-screen Wave only (no card buttons).
  assert.match(waves, /pathname:\s*"\/wave\/\[id\]"/);
  assert.match(waves, /openWave|onOpen=\{\(\) => openWave/);

  const waveScreen = readFileSync(path.join(root, "app/wave/[id].tsx"), "utf8");
  assert.match(waveScreen, /SoftIconDisc/);
  assert.match(waveScreen, /closeToOrigin|\/\(tabs\)\/waves/);
  assert.match(waveScreen, /accessibilityLabel="Close"/);
  assert.match(waveScreen, /accessibilityHint="Returns to the Waves inbox"/);
  // Existing full-screen actions only — no new invent.
  assert.match(waveScreen, /Report this photo/);
  assert.match(waveScreen, /Play |Stop|onPlay/);
  assert.match(waveScreen, /Discover|setDetails/);
  assert.match(waveScreen, /Hide details/);
  assert.doesNotMatch(waveScreen, /Wave back|label="Dismiss"|Offer a Wave/);
  assert.doesNotMatch(waveScreen, /accessibilityLabel="Dismiss"/);

  const app = readFileSync(path.join(root, "state/AppState.tsx"), "utf8");
  assert.doesNotMatch(app, /offersToAccept\(/);
  assert.match(app, /isPreviewOfferId/);
  assert.match(app, /previewWaveAfterAccept/);
  assert.match(app, /resolvePreviewOffer\(/);
});
