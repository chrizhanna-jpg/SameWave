/**
 * Preview-only inbox fixtures so Make a wave / Waves caught can be exercised
 * without production or Neon writes. Gated by testPhotosBuildEnabled() —
 * Expo preview always enables samples (ignores AsyncStorage; no Account toggle).
 * Never in release builds.
 */
import type { ImageSource } from "expo-image";

import {
  demoOfferThumbMine,
  demoOfferThumbTheirs,
  isDemoOfferId,
} from "./demoInbox";
import type { Offer, Wave } from "./types";
import {
  peekSamplePhotosToggle,
  shuffleList,
  testPhotosBuildEnabled,
} from "./testPhotos";
import { sortOffers } from "./waves";

const PREVIEW_OFFER_ID_PREFIX = "preview-inbox-offer-";

/** @deprecated prefer previewWaveIdForOffer — first fixture still maps here. */
export const PREVIEW_OFFER_WAVE_ID = "test_wave_kinship_same_day_planet";
export const PREVIEW_OFFER_MY_PHOTO_ID = "test_sample_03";
/** Their side of offer-1 — hills fixture (same local day, different country). */
export const PREVIEW_OFFER_THEIR_PHOTO_ID = "test_sample_04";

type PreviewOfferResolution = "accepted" | "dismissed";

type PreviewOfferSpec = {
  id: string;
  /** Fixture Wave id formed on local match-back. */
  waveId: string;
  mineIdx: number;
  theirsIdx: number;
  minePhotoId: string;
  theirPhotoId: string;
  theirEmotion: string;
  theirTopic: string;
  theirCountryCode: string;
  createdAt: string;
  /** Making Waves tile shows one photo. Full screen is still the pair. */
  singlePhoto?: boolean;
};

/**
 * Seven pairs = all 14 fixtures once. Kinship tiers (time-primary) via
 * Match / Ripples received → Offer a Wave:
 *  1) Same day, same planet! (FR/DE) — top mission beat
 *  2) Same day, same planet! + same-country nicety (GB) — single-photo tile
 *  3) Same week, same country (US)
 *  4) Same month, same continent (IT / ES)
 *  5) Same year, same planet (AU / GB) — Sep vs Jun, not same quarter
 *  6) Same week, same continent (NL / IE)
 *  7) Same week, same planet (NL / IN)
 */
export const PREVIEW_OFFER_SPECS: readonly PreviewOfferSpec[] = [
  {
    id: `${PREVIEW_OFFER_ID_PREFIX}1`,
    waveId: "test_wave_kinship_same_day_planet",
    mineIdx: 2,
    theirsIdx: 3,
    minePhotoId: "test_sample_03",
    theirPhotoId: "test_sample_04",
    theirEmotion: "gratitude",
    theirTopic: "countryside",
    theirCountryCode: "DE",
    createdAt: "2026-11-20T14:30:00.000Z",
  },
  {
    id: `${PREVIEW_OFFER_ID_PREFIX}2`,
    waveId: "test_wave_kinship_same_day_country",
    mineIdx: 0,
    theirsIdx: 1,
    minePhotoId: "test_sample_01",
    theirPhotoId: "test_sample_02",
    theirEmotion: "joy",
    theirTopic: "coffee",
    theirCountryCode: "GB",
    createdAt: "2026-11-19T11:05:00.000Z",
    singlePhoto: true,
  },
  {
    id: `${PREVIEW_OFFER_ID_PREFIX}3`,
    waveId: "test_wave_kinship_week_country",
    mineIdx: 6,
    theirsIdx: 10,
    minePhotoId: "test_sample_07",
    theirPhotoId: "test_sample_11",
    theirEmotion: "joy",
    theirTopic: "pets",
    theirCountryCode: "US",
    createdAt: "2026-11-18T18:20:00.000Z",
  },
  {
    id: `${PREVIEW_OFFER_ID_PREFIX}4`,
    waveId: "test_wave_kinship_month_continent",
    mineIdx: 4,
    theirsIdx: 5,
    minePhotoId: "test_sample_05",
    theirPhotoId: "test_sample_06",
    theirEmotion: "lonely",
    theirTopic: "mountains",
    theirCountryCode: "ES",
    createdAt: "2026-11-17T09:00:00.000Z",
  },
  {
    id: `${PREVIEW_OFFER_ID_PREFIX}5`,
    waveId: "test_wave_kinship_year_planet",
    mineIdx: 7,
    theirsIdx: 13,
    minePhotoId: "test_sample_08",
    theirPhotoId: "test_sample_14",
    theirEmotion: "gratitude",
    theirTopic: "dinner",
    theirCountryCode: "GB",
    createdAt: "2026-11-16T16:40:00.000Z",
  },
  {
    id: `${PREVIEW_OFFER_ID_PREFIX}6`,
    waveId: "test_wave_kinship_week_continent",
    mineIdx: 8,
    theirsIdx: 12,
    minePhotoId: "test_sample_09",
    theirPhotoId: "test_sample_13",
    theirEmotion: "calm",
    theirTopic: "weather",
    theirCountryCode: "IE",
    createdAt: "2026-11-15T10:15:00.000Z",
  },
  {
    id: `${PREVIEW_OFFER_ID_PREFIX}7`,
    waveId: "test_wave_kinship_week_planet",
    mineIdx: 9,
    theirsIdx: 11,
    minePhotoId: "test_sample_10",
    theirPhotoId: "test_sample_12",
    theirEmotion: "wonder",
    theirTopic: "city",
    theirCountryCode: "IN",
    createdAt: "2026-11-14T13:45:00.000Z",
  },
];

/** In-memory only — preview session; never persisted / never sent to API. */
const previewOfferVerdicts = new Map<string, PreviewOfferResolution>();

/**
 * Active pending generation of sample offers. Starts as the template specs;
 * when every active id has a verdict, {@link maybeRefillPreviewOffers} clones
 * a new generation with fresh ids/timestamps (same bundled images). On-device
 * only — never written to Neon.
 */
let activePreviewSpecs: PreviewOfferSpec[] = PREVIEW_OFFER_SPECS.map((s) => ({ ...s }));
/** Every generation kept so accept → Wave can still resolve an older id. */
const knownPreviewSpecs = new Map<string, PreviewOfferSpec>(
  PREVIEW_OFFER_SPECS.map((s) => [s.id, s]),
);
let previewRefillGeneration = 0;
/** Last resolved sample photo ids — refill must not lead with the same pair. */
let lastPresentedMinePhotoId: string | null = null;
let lastPresentedTheirPhotoId: string | null = null;
/** Injected RNG for deterministic refill tests. */
let previewRefillRandom: () => number = Math.random;

export function peekPreviewOfferResolution(
  offerId?: string,
): PreviewOfferResolution | null {
  if (offerId) return previewOfferVerdicts.get(offerId) ?? null;
  // Legacy: any verdict (tests that used a single global).
  const first = previewOfferVerdicts.values().next();
  return first.done ? null : first.value;
}

/** Mark a sample Ripple decided — leaves Make a wave; no network. */
export function resolvePreviewOffer(
  offerId: string,
  verdict: PreviewOfferResolution,
): void {
  if (!testPhotosBuildEnabled()) return;
  if (!isPreviewOfferId(offerId)) return;
  previewOfferVerdicts.set(offerId, verdict);
  const spec = specFor(offerId);
  if (spec) {
    lastPresentedMinePhotoId = spec.minePhotoId;
    lastPresentedTheirPhotoId = spec.theirPhotoId;
  }
}

/**
 * Undo a sample Wave: clear the accept verdict so the Ripple returns to
 * Make a wave. No network. Returns the offer id when a preview Wave matched.
 */
export function undoPreviewWave(waveId: string): string | null {
  if (!testPhotosBuildEnabled()) return null;
  for (const spec of knownPreviewSpecs.values()) {
    if (spec.waveId !== waveId) continue;
    previewOfferVerdicts.delete(spec.id);
    return spec.id;
  }
  return null;
}

/** Test helper — reset between cases (and back to generation 0 templates). */
export function resetPreviewOfferResolution(): void {
  previewOfferVerdicts.clear();
  previewRefillGeneration = 0;
  activePreviewSpecs = PREVIEW_OFFER_SPECS.map((s) => ({ ...s }));
  knownPreviewSpecs.clear();
  for (const s of PREVIEW_OFFER_SPECS) knownPreviewSpecs.set(s.id, s);
  lastPresentedMinePhotoId = null;
  lastPresentedTheirPhotoId = null;
  previewRefillRandom = Math.random;
}

/** Test helper — deterministic shuffle for refill assertions. */
export function setPreviewRefillRandom(random: () => number): void {
  previewRefillRandom = random;
}

function specSharesLastPresented(spec: PreviewOfferSpec): boolean {
  const mine = lastPresentedMinePhotoId;
  const theirs = lastPresentedTheirPhotoId;
  if (!mine && !theirs) return false;
  return (
    (mine != null &&
      (spec.minePhotoId === mine || spec.theirPhotoId === mine)) ||
    (theirs != null &&
      (spec.minePhotoId === theirs || spec.theirPhotoId === theirs))
  );
}

/** Shuffle then rotate so the lead offer does not reuse the last shown photos. */
export function orderPreviewOfferSpecsForRefill(
  templates: readonly PreviewOfferSpec[],
  opts?: { random?: () => number },
): PreviewOfferSpec[] {
  const shuffled = shuffleList(
    templates.map((s) => ({ ...s })),
    opts?.random ?? previewRefillRandom,
  );
  if (shuffled.length > 1 && specSharesLastPresented(shuffled[0]!)) {
    const swapAt = shuffled.findIndex((s) => !specSharesLastPresented(s));
    if (swapAt > 0) {
      const head = shuffled[0]!;
      shuffled[0] = shuffled[swapAt]!;
      shuffled[swapAt] = head;
    }
  }
  return shuffled;
}

/** How many times the sample Ripple deck has been refilled this session. */
export function peekPreviewOfferRefillGeneration(): number {
  return previewRefillGeneration;
}

/**
 * When every active sample offer is accepted/dismissed, mint a new generation
 * with new ids + fresh createdAt. Shuffles the seven pairs and avoids leading
 * with the last-shown photos so Ripples received never repeats consecutively.
 */
function maybeRefillPreviewOffers(): void {
  if (!testPhotosBuildEnabled()) return;
  if (activePreviewSpecs.length === 0) return;
  if (activePreviewSpecs.some((s) => !previewOfferVerdicts.has(s.id))) return;

  previewRefillGeneration += 1;
  const gen = previewRefillGeneration;
  const now = Date.now();
  const ordered = orderPreviewOfferSpecsForRefill(PREVIEW_OFFER_SPECS);
  activePreviewSpecs = ordered.map((template, i) => {
    const baseWave = template.waveId.replace(/^test_wave_/, "");
    const spec: PreviewOfferSpec = {
      ...template,
      id: `${PREVIEW_OFFER_ID_PREFIX}r${gen}-${i + 1}`,
      waveId: `test_wave_r${gen}_${baseWave}`,
      // Newest-first sort keeps this shuffled lead on the left of Make a wave.
      createdAt: new Date(now - i * 45_000).toISOString(),
    };
    knownPreviewSpecs.set(spec.id, spec);
    return spec;
  });
}

/**
 * UI_SHOTS may pad Make-a-wave rows as `${id}__padN` for scroll demos.
 * Strip that suffix before preview/live offer lookup.
 */
export function stripUiShotOfferPad(id: string): string {
  return id.replace(/__pad\d+$/, "");
}

export function isPreviewOfferId(id: string): boolean {
  return stripUiShotOfferPad(id).startsWith(PREVIEW_OFFER_ID_PREFIX);
}

/** Spec says this Making Waves row is one photo. Ignores the build gate. */
export function previewOfferIsSinglePhoto(offerId: string): boolean {
  return specFor(offerId)?.singlePhoto === true;
}

/**
 * Single-photo tile only in a TEST_PHOTOS build. Production / AAB always
 * paints the pair, and the offer never leaves the device.
 */
export function isPreviewSinglePhotoOffer(offerId: string): boolean {
  if (!testPhotosBuildEnabled()) return false;
  return previewOfferIsSinglePhoto(offerId);
}

export function previewWaveIdForOffer(offerId: string): string | null {
  return specFor(offerId)?.waveId ?? null;
}

function specFor(offerId: string): PreviewOfferSpec | null {
  const bare = stripUiShotOfferPad(offerId);
  return knownPreviewSpecs.get(bare) ?? null;
}

/**
 * Wave to show under Waves after a sample match-back.
 * Built from the offer spec (distinct photos per offer), not the shared
 * bonus-ladder fixture table. Lazy-loads catalog URIs when available.
 */
export function previewWaveAfterAccept(offerId?: string): Wave | null {
  if (!testPhotosBuildEnabled()) return null;
  const id = offerId ?? PREVIEW_OFFER_SPECS[0]!.id;
  if (previewOfferVerdicts.get(id) !== "accepted") return null;
  const spec = specFor(id);
  if (!spec) return null;

  type Meta = {
    id: string;
    takenAt: string;
    countryCode: string;
    lat: number;
    lng: number;
    theme: string;
    emotion: string;
    file: string;
  };

  let mineMeta: Meta | null = null;
  let theirsMeta: Meta | null = null;
  let mineUri: string | null = null;
  let theirsUri: string | null = null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const catalog = require("../assets/test-photos/catalog") as {
      TEST_PHOTO_META: readonly Meta[];
      getTestPhotoCandidates: () => { id: string; uri: string }[];
    };
    mineMeta = catalog.TEST_PHOTO_META.find((m) => m.id === spec.minePhotoId) ?? null;
    theirsMeta = catalog.TEST_PHOTO_META.find((m) => m.id === spec.theirPhotoId) ?? null;
    const cands = catalog.getTestPhotoCandidates();
    mineUri = cands.find((c) => c.id === spec.minePhotoId)?.uri ?? null;
    theirsUri = cands.find((c) => c.id === spec.theirPhotoId)?.uri ?? null;
  } catch {
    /* node:test without RN catalog */
  }

  const mineCapture = mineMeta?.countryCode ?? "GB";
  const theirsCapture = theirsMeta?.countryCode ?? spec.theirCountryCode;
  return {
    id: spec.waveId,
    // Catch time = now so Waves caught inserts far left. Fixture createdAt is
    // kinship/demo chronology only (photo takenAt), not strip order.
    formedAt: new Date().toISOString(),
    startedByMe: false,
    mine: {
      photoId: spec.minePhotoId,
      uri: mineUri,
      countryCode: mineCapture,
      captureCountryCode: mineCapture,
      countrySource: "photo",
      takenAt: mineMeta?.takenAt ?? spec.createdAt,
      lat: mineMeta?.lat,
      lng: mineMeta?.lng,
      theme: mineMeta?.theme ?? "mountains",
      emotion: mineMeta?.emotion ?? "calm",
    },
    theirs: {
      photoId: spec.theirPhotoId,
      uri: theirsUri,
      countryCode: theirsCapture,
      captureCountryCode: theirsCapture,
      countrySource: "photo",
      takenAt: theirsMeta?.takenAt ?? spec.createdAt,
      lat: theirsMeta?.lat,
      lng: theirsMeta?.lng,
      theme: spec.theirTopic,
      emotion: spec.theirEmotion,
    },
  };
}

function bundledThumb(
  load: () => ImageSource,
  fallbackUri: string,
): ImageSource | null {
  if (!testPhotosBuildEnabled()) return null;
  try {
    return load();
  } catch {
    return { uri: fallbackUri };
  }
}

/** Static requires — Metro cannot resolve template-string require paths. */
const THUMB_SOURCES: ReadonlyArray<{ load: () => ImageSource; fallback: string }> = [
  {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    load: () => require("../assets/test-photos/01-mountain-lake.jpg") as ImageSource,
    fallback: "test-photos://01-mountain-lake.jpg",
  },
  {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    load: () => require("../assets/test-photos/02-coffee-hands.jpg") as ImageSource,
    fallback: "test-photos://02-coffee-hands.jpg",
  },
  {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    load: () => require("../assets/test-photos/03-forest-path.jpg") as ImageSource,
    fallback: "test-photos://03-forest-path.jpg",
  },
  {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    load: () => require("../assets/test-photos/04-sunlit-hills.jpg") as ImageSource,
    fallback: "test-photos://04-sunlit-hills.jpg",
  },
  {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    load: () => require("../assets/test-photos/05-foggy-hills.jpg") as ImageSource,
    fallback: "test-photos://05-foggy-hills.jpg",
  },
  {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    load: () => require("../assets/test-photos/06-starry-mountain.jpg") as ImageSource,
    fallback: "test-photos://06-starry-mountain.jpg",
  },
  {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    load: () => require("../assets/test-photos/07-beach.jpg") as ImageSource,
    fallback: "test-photos://07-beach.jpg",
  },
  {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    load: () => require("../assets/test-photos/08-ocean-wave.jpg") as ImageSource,
    fallback: "test-photos://08-ocean-wave.jpg",
  },
  {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    load: () => require("../assets/test-photos/09-street-food.jpg") as ImageSource,
    fallback: "test-photos://09-street-food.jpg",
  },
  {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    load: () => require("../assets/test-photos/10-city-bike.jpg") as ImageSource,
    fallback: "test-photos://10-city-bike.jpg",
  },
  {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    load: () => require("../assets/test-photos/11-dog-park.jpg") as ImageSource,
    fallback: "test-photos://11-dog-park.jpg",
  },
  {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    load: () => require("../assets/test-photos/12-night-neon.jpg") as ImageSource,
    fallback: "test-photos://12-night-neon.jpg",
  },
  {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    load: () => require("../assets/test-photos/13-rain-street.jpg") as ImageSource,
    fallback: "test-photos://13-rain-street.jpg",
  },
  {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    load: () => require("../assets/test-photos/14-market-stall.jpg") as ImageSource,
    fallback: "test-photos://14-market-stall.jpg",
  },
];

function bundledThumbAt(index: number): ImageSource | null {
  const entry = THUMB_SOURCES[index] ?? THUMB_SOURCES[0]!;
  return bundledThumb(entry.load, entry.fallback);
}

/**
 * Bundled JPEG require() for a `test_sample_NN` id — Match bottom localSource
 * when the network/asset uri is missing (mirrors inbox thumb helpers).
 */
export function bundledSamplePhotoSource(photoId: string): ImageSource | null {
  if (!testPhotosBuildEnabled()) return null;
  const match = /^test_sample_(\d+)$/.exec(photoId);
  if (!match) return null;
  const idx = Number(match[1]) - 1;
  if (!Number.isFinite(idx) || idx < 0) return null;
  return bundledThumbAt(idx);
}

/** Prefer a require() ImageSource; ignore { uri } wrappers. */
export function asBundledImageSource(
  source: ImageSource | number | null | undefined,
): ImageSource | number | null {
  if (source == null) return null;
  if (typeof source === "number") return source;
  if (typeof source === "object" && source && !("uri" in source)) return source;
  return null;
}

/** Bundled thumb for their side of the first preview inbox card. */
export function previewOfferTheirThumbSource(): ImageSource | null {
  return bundledThumbAt(1);
}

/** Bundled thumb for your side of the first preview inbox card. */
export function previewOfferMyThumbSource(): ImageSource | null {
  return bundledThumbAt(0);
}

/** @deprecated use previewOfferTheirThumbSource */
export function previewOfferThumbSource(): ImageSource | null {
  return previewOfferTheirThumbSource();
}

function previewUriAt(index: number): string | null {
  if (!testPhotosBuildEnabled()) return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const catalog = require("../assets/test-photos/catalog") as {
      getTestPhotoCandidates: () => { uri: string }[];
    };
    const rows = catalog.getTestPhotoCandidates();
    return rows[index]?.uri ?? rows[0]?.uri ?? null;
  } catch {
    return null;
  }
}

function offerFromSpec(spec: PreviewOfferSpec): Offer {
  return {
    id: spec.id,
    myPhotoId: spec.minePhotoId,
    theirPhotoId: spec.theirPhotoId,
    createdAt: spec.createdAt,
    myUri: previewUriAt(spec.mineIdx),
    theirUri: previewUriAt(spec.theirsIdx),
    theirEmotion: spec.theirEmotion,
    theirTopic: spec.theirTopic,
    theirCountryCode: spec.theirCountryCode,
  };
}

function sampleDataWanted(explicit?: boolean): boolean {
  if (!testPhotosBuildEnabled()) return false;
  if (typeof explicit === "boolean") return explicit;
  // Preview build: always on (peek ignores AsyncStorage Off).
  return peekSamplePhotosToggle() !== false;
}

/**
 * Pending sample Ripples for Expo preview when Sample data is on.
 * Never written to the API. Live offers stay; samples append when missing.
 * Exhausted generations auto-refill (new ids / timestamps, same images).
 */
export function withOptionalSampleOffers(
  offers: readonly Offer[],
  opts?: { useSampleData?: boolean },
): Offer[] {
  if (!testPhotosBuildEnabled()) return [...offers];
  if (!sampleDataWanted(opts?.useSampleData)) {
    return offers.filter((o) => !isPreviewOfferId(o.id));
  }
  maybeRefillPreviewOffers();
  const live = offers.filter((o) => !isPreviewOfferId(o.id));
  const liveIds = new Set(live.map((o) => o.id));
  const samples = activePreviewSpecs
    .filter((s) => !previewOfferVerdicts.has(s.id) && !liveIds.has(s.id))
    .map(offerFromSpec);
  // Newest received Ripple on the left — not sample-then-live raw append order.
  return sortOffers([...samples, ...live]);
}

/** Lookup pending offer including a sample seed (when Sample data is on). */
export function findOfferIncludingPreview(
  offers: readonly Offer[],
  offerId: string,
): Offer | null {
  const bareId = stripUiShotOfferPad(offerId);
  const live =
    offers.find((o) => o.id === offerId) ??
    offers.find((o) => o.id === bareId);
  if (live) return live;
  if (!isPreviewOfferId(bareId) || !testPhotosBuildEnabled()) return null;
  if (previewOfferVerdicts.has(bareId) || previewOfferVerdicts.has(offerId)) {
    return null;
  }
  if (!sampleDataWanted()) return null;
  const spec = specFor(bareId);
  return spec ? offerFromSpec(spec) : null;
}

/** Their photo source for an inbox thumb — live URI or preview JPEG. */
export function inboxOfferTheirThumbSource(offer: Offer): ImageSource | null {
  if (offer.theirUri) return { uri: offer.theirUri };
  if (isDemoOfferId(offer.id)) return demoOfferThumbTheirs(offer);
  if (!isPreviewOfferId(offer.id)) return null;
  const spec = specFor(offer.id);
  return bundledThumbAt(spec?.theirsIdx ?? 1);
}

/** Your photo source for an inbox thumb — live URI or preview JPEG. */
export function inboxOfferMyThumbSource(offer: Offer): ImageSource | null {
  if (offer.myUri) return { uri: offer.myUri };
  if (isDemoOfferId(offer.id)) return demoOfferThumbMine(offer);
  if (!isPreviewOfferId(offer.id)) return null;
  const spec = specFor(offer.id);
  return bundledThumbAt(spec?.mineIdx ?? 0);
}

/** @deprecated use inboxOfferTheirThumbSource */
export function inboxOfferThumbSource(offer: Offer): ImageSource | null {
  return inboxOfferTheirThumbSource(offer);
}
