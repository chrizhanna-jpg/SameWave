import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  buildDiscoverShareCopy,
  canShareDiscoverPhotos,
  DISCOVER_SHARE_CARD_H,
  DISCOVER_SHARE_CARD_W,
  DISCOVER_SHARE_PHOTO_W,
  discoverShareClosenessLine,
  discoverShareMessage,
  discoverSharePlaceLabel,
  DISCOVER_SHARE_HOME_TAGLINE,
  DISCOVER_SHARE_HOME_TAGLINE_WIDE_LINE,
  isShareCancelError,
  SHARE_CARD_CLOSENESS_LONGEST,
  shareCardClosenessFontSize,
  SHARE_CARD_STRAPLINE_FONT_SIZE,
  DISCOVER_SHARE_ICON_OPAQUE_BOUNDS,
  shareCardIconVisibleMetrics,
  shareCardHomeTaglineFontSize,
  shareCardHomeTaglineMeasuredWidth,
} from "../core/discoverShare";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");

test("share card Home tagline matches Home screen wording", () => {
  const home = readFileSync(path.join(root, "app/(tabs)/home.tsx"), "utf8");
  assert.equal(
    DISCOVER_SHARE_HOME_TAGLINE,
    "Someone, somewhere is\nhaving a similar moment.",
  );
  assert.match(home, /Someone, somewhere is\{"\\n"\}having a similar moment\./);
});

test("Sky card constants are 1080×1350 with 623px photo column", () => {
  assert.equal(DISCOVER_SHARE_CARD_W, 1080);
  assert.equal(DISCOVER_SHARE_CARD_H, 1350);
  assert.equal(DISCOVER_SHARE_PHOTO_W, 623);
});

test("discoverShareClosenessLine uses time + place tiers, never feeling", () => {
  assert.equal(
    discoverShareClosenessLine({ time: "day", place: "planet" }),
    "Same day. Same planet.",
  );
  assert.equal(
    discoverShareClosenessLine({ time: "week", place: "country" }),
    "Same week. Same country.",
  );
  assert.equal(
    discoverShareClosenessLine({ time: "month", place: "continent" }),
    "Same month. Same continent.",
  );
  assert.equal(
    discoverShareClosenessLine({ time: "quarter", place: "planet" }),
    "Same quarter. Same planet.",
  );
  assert.equal(discoverShareClosenessLine({ time: null, place: "planet" }), "Same planet");
  assert.doesNotMatch(
    discoverShareClosenessLine({ time: "day", place: "planet" }),
    /feeling/i,
  );
});

test("discoverSharePlaceLabel is small-caps country (city when known)", () => {
  assert.equal(discoverSharePlaceLabel({ countryLabel: "France" }), "FRANCE");
  assert.equal(
    discoverSharePlaceLabel({ city: "Paris", countryLabel: "France" }),
    "PARIS, FRANCE",
  );
  assert.equal(discoverSharePlaceLabel({}), null);
});

test("buildDiscoverShareCopy wires closeness, sides, tagline — no names", () => {
  const copy = buildDiscoverShareCopy({
    kinship: { time: "day", place: "planet" },
    mine: { countryLabel: "France", topic: "coffee", emotion: "calm" },
    theirs: { countryLabel: "Japan", topic: "family", emotion: "hope" },
  });
  assert.equal(copy.closeness, "Same day. Same planet.");
  assert.match(copy.tagline, /Send a ripple, catch a wave/i);
  assert.equal(copy.mine.place, "FRANCE");
  assert.equal(copy.mine.topic, "Coffee & tea");
  assert.equal(copy.mine.feeling, "Calm");
  assert.doesNotMatch(JSON.stringify(copy), /\bYou\b|\bThem\b|@|account|latitude|longitude|GPS/i);
  assert.doesNotMatch(copy.closeness, /feeling/i);
});

test("discoverShareMessage is kinship text only — no names or GPS", () => {
  const msg = discoverShareMessage(
    buildDiscoverShareCopy({
      kinship: { time: "day", place: "planet" },
      mine: { countryLabel: "France", topic: "coffee", emotion: "calm" },
      theirs: { countryLabel: "Italy", topic: "family", emotion: "hope" },
    }),
  );
  assert.match(msg, /Same day\. Same planet\./);
  assert.match(msg, /SameWave/);
  assert.match(msg, /Send a ripple, catch a wave/);
  assert.doesNotMatch(msg, /\bYou\b|\bThem\b|@|account|latitude|longitude|GPS/i);
});

test("canShareDiscoverPhotos requires both uris (text fallback if a photo is missing)", () => {
  assert.equal(canShareDiscoverPhotos(null, null), false);
  assert.equal(canShareDiscoverPhotos("file://a.jpg", null), false);
  assert.equal(canShareDiscoverPhotos(null, "https://x/b.jpg"), false);
  assert.equal(canShareDiscoverPhotos("file://a.jpg", "https://x/b.jpg"), true);
});

test("isShareCancelError recognises cancel/dismiss", () => {
  assert.equal(isShareCancelError({ message: "User did not share" }), false);
  assert.equal(isShareCancelError({ message: "Share canceled" }), true);
  assert.equal(isShareCancelError({ message: "dismissed" }), true);
  assert.equal(isShareCancelError(null), false);
});

test("Wave Discover hosts share control and off-screen Sky share card", () => {
  const wave = readFileSync(path.join(root, "app/wave/[id].tsx"), "utf8");
  assert.match(wave, /Share discovery/);
  assert.match(wave, /onShareDiscover/);
  assert.match(wave, /DiscoverShareCard/);
  assert.match(wave, /shareDiscoverCard/);
  assert.match(wave, /buildDiscoverShareCopy/);
  assert.match(wave, /accessibilityLabel="Share discovery"/);
  assert.match(wave, /name="share"/);
});

test("Sky DiscoverShareCard uses wave seam math, Inter, and Sky colours", () => {
  const card = readFileSync(path.join(root, "components/DiscoverShareCard.tsx"), "utf8");
  assert.match(card, /DISCOVER_SHARE_CARD_W|1080/);
  assert.match(card, /DISCOVER_SHARE_CARD_H|1350/);
  assert.match(card, /DISCOVER_SHARE_PHOTO_W|623/);
  assert.match(card, /logoWaveCurve|seamStrokePath|waveClipAbove|waveClipBelow/);
  assert.match(card, /waveJoin\.(stroke|shadow)/);
  assert.match(card, /#187346|BRAND_GREEN/);
  assert.match(card, /#0E62D0|BRAND_BLUE/);
  assert.match(card, /TEXT_BLOCK_LEFT = GRID \* 6/);
  assert.match(card, /TEXT_BLOCK_LEFT/);
  assert.match(card, /TEXT_BLOCK_WIDTH/);
  assert.match(card, /shareCardHomeTaglineFontSize/);
  assert.match(card, /shareCardClosenessFontSize/);
  assert.match(card, /from "@\/core\/discoverShare"/);
  assert.match(card, /logoRow/);
  assert.match(card, /ShareCardWaveMotifUnderline/);
  assert.match(card, /SHARE_CARD_WAVE_MOTIF_BAND\s*=\s*56/);
  assert.match(card, /SHARE_CARD_WAVE_MOTIF_STROKE\s*=\s*5/);
  assert.match(card, /logoWaveCurve\(width,\s*SHARE_CARD_WAVE_MOTIF_BAND\)/);
  assert.match(card, /CaptionPhotoStack/);
  assert.match(card, /captionStack/);
  assert.match(card, /styles\.location/);
  assert.match(card, /Location → topic → feeling/i);
  assert.doesNotMatch(card, /CaptionWaveMotif|FeelingWaveUnderline|FeelingTitle|feelingTitleBlock/);
  assert.match(card, /numberOfLines=\{1\}/);
  assert.match(card, /SHARE_CARD_CLOSENESS_LONGEST/);
  assert.match(card, /PHOTO_SEAM_Y/);
  assert.match(card, /seamMidY\(photoH\)/);
  assert.match(card, /closenessTop/);
  assert.match(card, /font\.bold|Inter/);
  assert.match(card, /preserveAspectRatio="xMidYMid slice"/);
  assert.match(card, /BrandMark/);
  assert.match(card, /SHARE_CARD_BRAND_MARK_SCALE = SHARE_CARD_BRAND_MARK_SCALE_PRIOR \* 2/);
  assert.match(card, /logoRow/);
  assert.doesNotMatch(card, /<BrandMark[\s\S]*?withName/);
  assert.match(card, /No separate wordmark|without `withName`/);
  assert.match(card, /SHARE_CARD_BRAND_MARK_BASE_SIZE\s*=\s*112/);
  assert.match(card, /logoScaleInner/);
  assert.match(card, /SHARE_CARD_STRAPLINE_SCALE\s*=\s*1\.5/);
  assert.match(card, /straplinePhrase/);
  assert.match(card, /flexWrap:\s*"wrap"/);
  assert.match(card, /DISCOVER_SHARE_HOME_TAGLINE/);
  assert.match(card, /styles\.homeTagline/);
  assert.match(card, /shareCardIconVisibleMetrics/);
  assert.match(card, /marginTop: -Math\.round\(iconVisible\.visibleTopTrim\)/);
  assert.match(card, /SHARE_CARD_HEADER_TOP_GAP = GRID \* 2/);
  assert.match(card, /logoRow:[\s\S]*?paddingTop: SHARE_CARD_HEADER_TOP_GAP/);
  assert.match(card, /taglineTop = visibleIconBottomY \+ SHARE_CARD_LOGO_TO_TAGLINE_GAP/);
  assert.match(card, /position: "absolute"/);
  assert.match(card, /SHARE_CARD_TAGLINE_TO_CAPTION_GAP = GRID \* 3/);
  assert.match(card, /SHARE_CARD_CAPTION_WAVE_TO_CLOSENESS_GAP = GRID \* 3/);
  assert.match(card, /SHARE_CARD_MINE_CAPTION_SHIFT = GRID \* 6/);
  assert.match(card, /mineAnchorFromHeader \+ SHARE_CARD_MINE_CAPTION_SHIFT/);
  assert.doesNotMatch(card, /mineAnchorMid/);
  assert.match(card, /mineAnchorFromCloseness/);
  assert.match(card, /Send a ripple/);
  assert.match(card, /catch a wave/);
  assert.match(card, /STRAPLINE_MARK_UI_BOOST = 1\.25/);
  assert.match(card, /STRAPLINE_RIPPLE_MARK_SIZE/);
  assert.match(card, /STRAPLINE_WAVE_MARK_WIDTH/);
  assert.match(card, /RippleMark/);
  assert.match(card, /Send a ripple[\s\S]*RippleMark/);
  assert.match(card, /catch a wave[\s\S]*WaveMark/);
  assert.doesNotMatch(card, /\bCircle\b/);
  assert.doesNotMatch(card, /We all live on the same planet/);
  assert.doesNotMatch(card, /Same feeling/i);
  assert.doesNotMatch(card, /connectorDot|styles\.connector\b|closenessSeamTick/);
  assert.match(card, /no rules, ticks, or connectors on the left at the seam/i);
});

test("shareCardIconVisibleMetrics matches icon.png opaque bounds at 3.6×", () => {
  const m = shareCardIconVisibleMetrics(112, 3.6);
  assert.deepEqual(DISCOVER_SHARE_ICON_OPAQUE_BOUNDS, {
    assetSize: 512,
    top: 59,
    left: 71,
    width: 370,
    height: 371,
  });
  assert.ok(Math.abs(m.visibleWidth - (370 / 512) * 403) < 1);
  assert.ok(Math.abs(m.visibleTopTrim - (59 / 512) * 403) < 1);
});

test("shareCardHomeTaglineFontSize keeps wide line within 98-100% of visible icon width", () => {
  const visibleW = shareCardIconVisibleMetrics(112, 3.6).visibleWidth;
  const size = shareCardHomeTaglineFontSize(visibleW);
  const measured = shareCardHomeTaglineMeasuredWidth(size);
  const ratio = measured / visibleW;
  assert.ok(ratio >= 0.98 && ratio <= 1);
});

test("shareCardClosenessFontSize fits the longest kinship line in the text block", () => {
  const width = 393;
  const size = shareCardClosenessFontSize(SHARE_CARD_CLOSENESS_LONGEST, width);
  assert.ok(size >= 22 && size <= 30);
  assert.ok(SHARE_CARD_CLOSENESS_LONGEST.length * size * 0.54 < width + 8);
});

test("discover share captures PNG 1080×1350 with text fallback", () => {
  const device = readFileSync(path.join(root, "device/discoverShare.ts"), "utf8");
  assert.match(device, /react-native-view-shot/);
  assert.match(device, /expo-sharing/);
  assert.match(device, /Sharing\.shareAsync/);
  assert.match(device, /Share\.share/);
  assert.match(device, /format:\s*"png"/);
  assert.match(device, /DISCOVER_SHARE_CARD_W|width:\s*1080|width:\s*DISCOVER_SHARE/);
  assert.match(device, /DISCOVER_SHARE_CARD_H|height:\s*1350|height:\s*DISCOVER_SHARE/);
  assert.match(device, /image\/png/);
  assert.match(device, /cacheDirectory|deleteAsync/);
  assert.match(device, /canShareDiscoverPhotos/);
});

test("Terms include Sharing Wave discoveries section", () => {
  const legal = readFileSync(path.join(root, "../api-server/src/routes/legal.ts"), "utf8");
  assert.match(legal, /Sharing Wave discoveries/);
  assert.match(legal, /photo taken by the other person/);
  assert.match(legal, /does not include your name, account details or exact location/);
  assert.match(legal, /Once a Wave is made, it stays until one of you uses Undo wave/);
  assert.match(legal, /To stop a Wave and its discovery being shared, use Undo wave/);
  assert.match(legal, /Last updated: 3 December 2026/);
});

test("Account past moments can remove an upload", () => {
  const past = readFileSync(path.join(root, "app/account-past-moments.tsx"), "utf8");
  assert.match(past, /removeUpload/);
  assert.match(past, /Remove upload/);
});
