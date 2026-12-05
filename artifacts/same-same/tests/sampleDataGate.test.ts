/**
 * Fixture gating: Sample data must never leak into release builds or real
 * API paths. Covers build flag + Account toggle + local match-back only.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  findOfferIncludingPreview,
  isPreviewOfferId,
  orderPreviewOfferSpecsForRefill,
  peekPreviewOfferRefillGeneration,
  PREVIEW_OFFER_SPECS,
  previewWaveAfterAccept,
  previewWaveIdForOffer,
  resetPreviewOfferResolution,
  resolvePreviewOffer,
  setPreviewRefillRandom,
  stripUiShotOfferPad,
  withOptionalSampleOffers,
} from "../core/sampleOffers";
import {
  orderSamplePool,
  testPhotosBuildEnabled,
  withOptionalSampleWaves,
  withOptionalTestPhotos,
} from "../core/testPhotos";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");
const samplesOn = process.env.EXPO_PUBLIC_TEST_PHOTOS === "1";

test("build gate: testPhotosBuildEnabled mirrors EXPO_PUBLIC_TEST_PHOTOS", () => {
  assert.equal(testPhotosBuildEnabled(), samplesOn);
});

test("sample offers stay empty when Sample data is off or build flag is off", () => {
  resetPreviewOfferResolution();
  assert.deepEqual(withOptionalSampleOffers([], { useSampleData: false }), []);
  if (!samplesOn) {
    assert.deepEqual(withOptionalSampleOffers([], { useSampleData: true }), []);
  }
});

test("sample offers seed multi pending Ripples only when gated on", () => {
  resetPreviewOfferResolution();
  const seeded = withOptionalSampleOffers([], { useSampleData: true });
  if (!samplesOn) {
    assert.deepEqual(seeded, []);
    return;
  }
  assert.equal(seeded.length, PREVIEW_OFFER_SPECS.length);
  for (const offer of seeded) {
    assert.ok(isPreviewOfferId(offer.id));
    assert.ok(offer.myPhotoId.startsWith("test_sample_"));
    assert.ok(offer.theirPhotoId.startsWith("test_sample_"));
    assert.ok(offer.theirEmotion);
    assert.ok(offer.theirTopic);
    assert.ok(offer.theirCountryCode);
  }
  // Live offers are preserved; samples prepend when missing.
  const live = [
    {
      id: "live-1",
      myPhotoId: "a",
      theirPhotoId: "b",
      createdAt: "2026-01-01T00:00:00.000Z",
      myUri: null,
      theirUri: null,
      theirEmotion: null,
      theirTopic: null,
      theirCountryCode: null,
    },
  ];
  const mixed = withOptionalSampleOffers(live, { useSampleData: true });
  assert.equal(mixed.length, PREVIEW_OFFER_SPECS.length + live.length);
  assert.equal(mixed[mixed.length - 1]!.id, "live-1");
});

test("sample Waves stay live-only when toggle is off (and when build flag is off)", () => {
  const live = [
    {
      id: "live-wave",
      formedAt: "2026-01-01T00:00:00.000Z",
      mine: {
        photoId: "m",
        uri: null,
        countryCode: null,
        countrySource: null,
        takenAt: null,
        theme: null,
        emotion: null,
      },
      theirs: {
        photoId: "t",
        uri: null,
        countryCode: null,
        countrySource: null,
        takenAt: null,
        theme: null,
        emotion: null,
      },
    },
  ];
  assert.deepEqual(
    withOptionalSampleWaves(live, { useSamplePhotos: false }),
    live,
  );
  // Preview starts with an empty Waves caught — never auto-append fixture Waves.
  assert.deepEqual(
    withOptionalSampleWaves(live, { useSamplePhotos: true }),
    live,
  );
  const wavesScreen = readFileSync(
    path.join(root, "app/(tabs)/waves.tsx"),
    "utf8",
  );
  assert.match(wavesScreen, /withOptionalSampleWaves\(waves,\s*\{\s*useSamplePhotos:\s*useSampleData/);
  const testPhotos = readFileSync(path.join(root, "core/testPhotos.ts"), "utf8");
  assert.match(testPhotos, /Waves caught starts empty|no longer auto-appended/);
});

test("Match deck samples also require the Sample data toggle", () => {
  const live = [
    {
      id: "live-c",
      score: 1,
      uri: "https://example.com/x.jpg",
      createdAt: null,
      theme: null,
      emotion: null,
      takenAt: null,
      countryCode: null,
    },
  ];
  assert.deepEqual(
    withOptionalTestPhotos(live, { useSamplePhotos: false }),
    live,
  );
  // Catalog pulls React Native — only assert the gate-off path in node:test.
  if (!samplesOn) {
    assert.deepEqual(
      withOptionalTestPhotos(live, { useSamplePhotos: true }),
      live,
    );
  }
  const match = readFileSync(path.join(root, "app/match.tsx"), "utf8");
  assert.match(match, /withOptionalTestPhotos/);
  assert.match(match, /useSamplePhotos:\s*samplesOn/);
});

test("local match-back never calls the network path for preview offer ids", () => {
  resetPreviewOfferResolution();
  const offerId = PREVIEW_OFFER_SPECS[0]!.id;
  resolvePreviewOffer(offerId, "accepted");
  if (samplesOn) {
    assert.ok(previewWaveAfterAccept(offerId));
  } else {
    assert.equal(previewWaveAfterAccept(offerId), null);
  }
  // Live ids are never treated as preview fixtures.
  assert.equal(isPreviewOfferId("echo-123"), false);
  resolvePreviewOffer("echo-123", "accepted");
  assert.equal(previewWaveAfterAccept("echo-123"), null);
  resetPreviewOfferResolution();

  const app = readFileSync(path.join(root, "state/AppState.tsx"), "utf8");
  // Preview branch returns before acceptOffer / dismissOffer.
  const previewBlock = app.slice(
    app.indexOf("if (isPreviewOfferId(offerId))"),
    app.indexOf("if (verdict === \"same\") await backend.acceptOffer"),
  );
  assert.match(previewBlock, /resolvePreviewOffer/);
  assert.match(previewBlock, /previewWaveAfterAccept\(offerId\)/);
  assert.doesNotMatch(previewBlock, /backend\.(accept|dismiss)Offer/);
});

test("Waves tab keeps preview sample offers despite Waves sharing fixture photo ids", () => {
  const waves = readFileSync(path.join(root, "app/(tabs)/waves.tsx"), "utf8");
  assert.match(
    waves,
    /isPreviewOfferId\(offer\.id\)(?:\s*\|\|\s*isDemoOfferId\(offer\.id\))?\)\s*return true/,
  );
  assert.match(waves, /findWaveByPhotos would empty/);
});

test("preview sample offers refill with new ids when all are consumed", () => {
  resetPreviewOfferResolution();
  if (!samplesOn) {
    assert.equal(peekPreviewOfferRefillGeneration(), 0);
    return;
  }
  const first = withOptionalSampleOffers([], { useSampleData: true });
  assert.equal(first.length, PREVIEW_OFFER_SPECS.length);
  assert.equal(peekPreviewOfferRefillGeneration(), 0);
  for (const offer of first) {
    resolvePreviewOffer(offer.id, "dismissed");
  }
  // Still generation 0 until the next list; then auto-refill.
  assert.equal(peekPreviewOfferRefillGeneration(), 0);
  const refilled = withOptionalSampleOffers([], { useSampleData: true });
  assert.equal(peekPreviewOfferRefillGeneration(), 1);
  assert.equal(refilled.length, PREVIEW_OFFER_SPECS.length);
  for (const offer of refilled) {
    assert.ok(isPreviewOfferId(offer.id));
    assert.match(offer.id, /preview-inbox-offer-r1-\d+/);
    assert.ok(offer.myPhotoId.startsWith("test_sample_"));
    assert.ok(findOfferIncludingPreview([], offer.id));
  }
  assert.ok(!refilled.some((o) => o.id === "preview-inbox-offer-1"));
  // Accept a refilled offer → Wave uses the new wave id (still on-device).
  const acceptId = refilled[0]!.id;
  resolvePreviewOffer(acceptId, "accepted");
  const wave = previewWaveAfterAccept(acceptId);
  assert.ok(wave);
  assert.equal(wave!.id, previewWaveIdForOffer(acceptId));
  assert.match(wave!.id, /^test_wave_r1_/);
});

test("preview refill shuffles and avoids last-shown sample photos", () => {
  resetPreviewOfferResolution();
  if (!samplesOn) return;
  const first = withOptionalSampleOffers([], { useSampleData: true });
  // Resolve oldest→newest so the last verdict is the leftmost (newest) pair.
  for (let i = first.length - 1; i >= 0; i--) {
    resolvePreviewOffer(first[i]!.id, "dismissed");
  }
  const blockedMine = first[0]!.myPhotoId;
  const blockedTheirs = first[0]!.theirPhotoId;
  // random=0 reverses via Fisher–Yates; without avoid, lead would be the old last
  // template — still must not reuse the just-shown (newest) photos.
  setPreviewRefillRandom(() => 0);
  const refilled = withOptionalSampleOffers([], { useSampleData: true });
  assert.equal(refilled.length, PREVIEW_OFFER_SPECS.length);
  const lead = refilled[0]!;
  assert.notEqual(lead.myPhotoId, blockedMine);
  assert.notEqual(lead.theirPhotoId, blockedTheirs);
  assert.notEqual(lead.myPhotoId, blockedTheirs);
  assert.notEqual(lead.theirPhotoId, blockedMine);

  resetPreviewOfferResolution();
  const blocked = PREVIEW_OFFER_SPECS[0]!;
  resolvePreviewOffer(blocked.id, "dismissed");
  // random=0 keeps index 0 as the first pick before avoid-swap.
  const ordered = orderPreviewOfferSpecsForRefill(PREVIEW_OFFER_SPECS, {
    random: () => 0,
  });
  assert.notEqual(ordered[0]!.id, blocked.id);
  assert.notEqual(ordered[0]!.minePhotoId, blocked.minePhotoId);
  assert.notEqual(ordered[0]!.theirPhotoId, blocked.theirPhotoId);
});

test("used preview sample drops until the others are used (no early refill)", () => {
  resetPreviewOfferResolution();
  if (!samplesOn) return;
  const seeded = withOptionalSampleOffers([], { useSampleData: true });
  assert.equal(seeded.length, PREVIEW_OFFER_SPECS.length);
  resolvePreviewOffer(seeded[0]!.id, "accepted");
  const remaining = withOptionalSampleOffers([], { useSampleData: true });
  assert.equal(remaining.length, PREVIEW_OFFER_SPECS.length - 1);
  assert.equal(peekPreviewOfferRefillGeneration(), 0);
  assert.ok(!remaining.some((o) => o.id === seeded[0]!.id));
});

test("preview Match samples recycle when every fixture was already excluded", () => {
  // Catalog pulls React Native — assert the recycle branch in source only.
  const testPhotos = readFileSync(path.join(root, "core/testPhotos.ts"), "utf8");
  assert.match(testPhotos, /recycling/);
  assert.match(testPhotos, /orderSamplePool/);
  assert.match(testPhotos, /never runs out of on-device fixtures/);
  assert.match(testPhotos, /avoidPhotoId/);
});

test("orderSamplePool shuffles on recycle and never leads with avoidId", () => {
  const pool = [
    { id: "a" },
    { id: "b" },
    { id: "c" },
  ];
  // random → always swap with index 0 keeps "a" first unless we avoid it.
  const led = orderSamplePool(pool, {
    avoidId: "a",
    shuffle: true,
    random: () => 0,
  });
  assert.equal(led[0]!.id, "b");
  assert.deepEqual(
    led.map((r) => r.id).sort(),
    ["a", "b", "c"],
  );
});

test("preview forces sample photos on and Account has no Sample photos toggle", () => {
  const testPhotos = readFileSync(path.join(root, "core/testPhotos.ts"), "utf8");
  assert.match(testPhotos, /samewave\.testPhotos\.enabled/);
  assert.match(testPhotos, /ignored|ignore/);
  assert.match(testPhotos, /return true/);
  assert.doesNotMatch(testPhotos, /AsyncStorage\.getItem\(TOGGLE_KEY\)/);
  assert.doesNotMatch(testPhotos, /AsyncStorage\.setItem\(TOGGLE_KEY/);

  const account = readFileSync(path.join(root, "app/account.tsx"), "utf8");
  assert.doesNotMatch(account, /SamplePhotosToggleRow|SamplePhotosAccountRow/);
  assert.doesNotMatch(account, /Sample photos \(preview only\)/);

  const previewWaveIdx = account.indexOf("Preview Wave tap");
  assert.ok(previewWaveIdx > 0, "Account keeps Preview Wave tap for dev/preview");
  const previewWaveGate = account.slice(Math.max(0, previewWaveIdx - 220), previewWaveIdx);
  assert.match(
    previewWaveGate,
    /__DEV__\s*\|\|\s*samplesAvailable/,
    "Preview Wave tap must be gated like other preview-only Account rows",
  );

  const stub = readFileSync(
    path.join(root, "assets/test-photos/stub.disabled.js"),
    "utf8",
  );
  assert.match(stub, /function SamplePhotosToggleRow/);
  assert.match(stub, /return null/);
});

test("preview offer ids never look like production echo / wave ids", () => {
  for (const spec of PREVIEW_OFFER_SPECS) {
    assert.ok(spec.id.startsWith("preview-inbox-offer-"));
    assert.ok(spec.waveId.startsWith("test_wave_"));
    assert.ok(spec.minePhotoId.startsWith("test_sample_"));
    assert.ok(spec.theirPhotoId.startsWith("test_sample_"));
  }
});

test("UI_SHOTS __pad suffix strips for preview offer lookup", () => {
  resetPreviewOfferResolution();
  const bare = PREVIEW_OFFER_SPECS[0]!.id;
  const padded = `${bare}__pad3`;
  assert.equal(stripUiShotOfferPad(padded), bare);
  assert.equal(isPreviewOfferId(padded), true);
  if (!samplesOn) return;
  const found = findOfferIncludingPreview([], padded);
  assert.ok(found);
  assert.equal(found!.id, bare);
});
