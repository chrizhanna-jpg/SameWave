/**
 * Client-only demo Ripples + caught Waves for Expo preview (badge / counts UX).
 * Gated by EXPO_PUBLIC_DEMO_INBOX=1 — omitted from release bundles when unset.
 * Never calls the API.
 */
import type { ImageSource } from "expo-image";

import type { Offer, SentRipple, Wave } from "@/core/types";
import {
  dedupeWavesByPhotoPair,
  sortOffers,
  sortWaves,
  unseenWaves,
  wavePhotoPairKey,
} from "@/core/waves";

export const DEMO_OFFER_PREFIX = "demo-inbox-offer-";
export const DEMO_SENT_PREFIX = "demo-sent-ripple-";
export const DEMO_WAVE_PREFIX = "demo_wave_";
export const DEMO_PHOTO_PREFIX = "demo_photo_";

/** Opened at demo start — heading shows 2 new, badge includes 2 unopened Waves. */
export const DEMO_OPENED_WAVE_ID = `${DEMO_WAVE_PREFIX}caught_opened`;

function stripUiShotOfferPad(id: string): string {
  return id.replace(/__pad\d+$/, "");
}

export function demoInboxBuildEnabled(): boolean {
  return process.env.EXPO_PUBLIC_DEMO_INBOX === "1";
}

export function isDemoOfferId(id: string): boolean {
  return stripUiShotOfferPad(id).startsWith(DEMO_OFFER_PREFIX);
}

export function isDemoSentRippleId(id: string): boolean {
  return String(id ?? "").startsWith(DEMO_SENT_PREFIX);
}

export function isDemoWaveId(id: string): boolean {
  return String(id ?? "").startsWith(DEMO_WAVE_PREFIX);
}

export function isLocalInboxOfferId(id: string): boolean {
  return isDemoOfferId(id);
}

type DemoOfferSpec = {
  id: string;
  waveId: string;
  minePhotoId: string;
  theirPhotoId: string;
  thumbMine: number;
  thumbTheirs: number;
  createdAt: string;
};

type DemoWaveSpec = {
  id: string;
  minePhotoId: string;
  theirPhotoId: string;
  thumbMine: number;
  thumbTheirs: number;
  formedAt: string;
  /** Account → Your Waves section split (demo only). */
  startedByMe: boolean | null;
};

const DEMO_OFFER_SPECS: readonly DemoOfferSpec[] = [
  {
    id: `${DEMO_OFFER_PREFIX}1`,
    waveId: `${DEMO_WAVE_PREFIX}from_offer_1`,
    minePhotoId: `${DEMO_PHOTO_PREFIX}01`,
    theirPhotoId: `${DEMO_PHOTO_PREFIX}02`,
    thumbMine: 0,
    thumbTheirs: 1,
    createdAt: "2026-12-05T10:00:00.000Z",
  },
  {
    id: `${DEMO_OFFER_PREFIX}2`,
    waveId: `${DEMO_WAVE_PREFIX}from_offer_2`,
    minePhotoId: `${DEMO_PHOTO_PREFIX}03`,
    theirPhotoId: `${DEMO_PHOTO_PREFIX}04`,
    thumbMine: 2,
    thumbTheirs: 3,
    createdAt: "2026-12-05T09:30:00.000Z",
  },
  {
    id: `${DEMO_OFFER_PREFIX}3`,
    waveId: `${DEMO_WAVE_PREFIX}from_offer_3`,
    minePhotoId: `${DEMO_PHOTO_PREFIX}05`,
    theirPhotoId: `${DEMO_PHOTO_PREFIX}06`,
    thumbMine: 4,
    thumbTheirs: 5,
    createdAt: "2026-12-05T09:00:00.000Z",
  },
];

type DemoSentSpec = {
  id: string;
  minePhotoId: string;
  theirPhotoId: string;
  thumbMine: number;
  thumbTheirs: number;
  sentAt: string;
  theirTopic: string;
};

const DEMO_SENT_SPECS: readonly DemoSentSpec[] = [
  {
    id: `${DEMO_SENT_PREFIX}1`,
    minePhotoId: `${DEMO_PHOTO_PREFIX}13`,
    theirPhotoId: `${DEMO_PHOTO_PREFIX}14`,
    thumbMine: 4,
    thumbTheirs: 5,
    sentAt: "2026-12-05T11:15:00.000Z",
    theirTopic: "sunset",
  },
  {
    id: `${DEMO_SENT_PREFIX}2`,
    minePhotoId: `${DEMO_PHOTO_PREFIX}15`,
    theirPhotoId: `${DEMO_PHOTO_PREFIX}16`,
    thumbMine: 6,
    thumbTheirs: 7,
    sentAt: "2026-12-05T10:45:00.000Z",
    theirTopic: "city",
  },
];

const DEMO_CAUGHT_SPECS: readonly DemoWaveSpec[] = [
  {
    id: `${DEMO_WAVE_PREFIX}caught_new_1`,
    minePhotoId: `${DEMO_PHOTO_PREFIX}07`,
    theirPhotoId: `${DEMO_PHOTO_PREFIX}08`,
    thumbMine: 6,
    thumbTheirs: 7,
    formedAt: "2026-12-05T08:00:00.000Z",
    startedByMe: false,
  },
  {
    id: `${DEMO_WAVE_PREFIX}caught_new_2`,
    minePhotoId: `${DEMO_PHOTO_PREFIX}09`,
    theirPhotoId: `${DEMO_PHOTO_PREFIX}10`,
    thumbMine: 8,
    thumbTheirs: 9,
    formedAt: "2026-12-05T07:30:00.000Z",
    startedByMe: true,
  },
  {
    id: DEMO_OPENED_WAVE_ID,
    minePhotoId: `${DEMO_PHOTO_PREFIX}11`,
    theirPhotoId: `${DEMO_PHOTO_PREFIX}12`,
    thumbMine: 10,
    thumbTheirs: 11,
    formedAt: "2026-12-05T07:00:00.000Z",
    startedByMe: false,
  },
];

const verdicts = new Map<string, "accepted" | "dismissed">();
/** Stable catch time per accepted demo Ripple — never refresh on each merge. */
const acceptedAt = new Map<string, string>();
const removedUploadIds = new Set<string>();
let demoRippleRemovedNoticePending = false;
const demoRippleRemovedNoticeListeners = new Set<() => void>();

export function isDemoPhotoId(photoId: string): boolean {
  return String(photoId ?? "").startsWith(DEMO_PHOTO_PREFIX);
}

export function removeDemoUpload(photoId: string): void {
  if (!demoInboxBuildEnabled() || !isDemoPhotoId(photoId)) return;
  removedUploadIds.add(photoId);
  for (const spec of DEMO_OFFER_SPECS) {
    if (spec.minePhotoId === photoId) {
      verdicts.set(spec.id, "dismissed");
    }
  }
  demoRippleRemovedNoticePending = true;
  demoRippleRemovedNoticeListeners.forEach((listen) => listen());
}

export function peekDemoRippleRemovedNotice(): boolean {
  return demoInboxBuildEnabled() && demoRippleRemovedNoticePending;
}

export function clearDemoRippleRemovedNotice(): void {
  demoRippleRemovedNoticePending = false;
}

export function subscribeDemoRippleRemovedNotice(listener: () => void): () => void {
  demoRippleRemovedNoticeListeners.add(listener);
  return () => demoRippleRemovedNoticeListeners.delete(listener);
}

/** Test helper */
export function resetDemoRippleRemovedNoticeForTests(): void {
  demoRippleRemovedNoticePending = false;
  demoRippleRemovedNoticeListeners.clear();
}

export function isDemoUploadRemoved(photoId: string): boolean {
  return removedUploadIds.has(photoId);
}

const THUMB_SOURCES: ReadonlyArray<() => ImageSource> = [
  () => require("../assets/test-photos/01-mountain-lake.jpg") as ImageSource,
  () => require("../assets/test-photos/02-coffee-hands.jpg") as ImageSource,
  () => require("../assets/test-photos/03-forest-path.jpg") as ImageSource,
  () => require("../assets/test-photos/04-sunlit-hills.jpg") as ImageSource,
  () => require("../assets/test-photos/05-foggy-hills.jpg") as ImageSource,
  () => require("../assets/test-photos/06-starry-mountain.jpg") as ImageSource,
  () => require("../assets/test-photos/07-beach.jpg") as ImageSource,
  () => require("../assets/test-photos/08-ocean-wave.jpg") as ImageSource,
  () => require("../assets/test-photos/09-street-food.jpg") as ImageSource,
  () => require("../assets/test-photos/10-city-bike.jpg") as ImageSource,
  () => require("../assets/test-photos/11-dog-park.jpg") as ImageSource,
  () => require("../assets/test-photos/12-night-neon.jpg") as ImageSource,
];

function bundledThumbAt(index: number): ImageSource | null {
  if (!demoInboxBuildEnabled()) return null;
  const load = THUMB_SOURCES[index] ?? THUMB_SOURCES[0];
  if (!load) return null;
  try {
    return load();
  } catch {
    return null;
  }
}

export function demoBundledThumbForPhotoId(photoId: string): ImageSource | null {
  if (!demoInboxBuildEnabled()) return null;
  const match = /^demo_photo_(\d+)$/.exec(photoId);
  if (!match) return null;
  const idx = Number(match[1]) - 1;
  return bundledThumbAt(idx % THUMB_SOURCES.length);
}

function sentFromSpec(spec: DemoSentSpec): SentRipple {
  return {
    id: spec.id,
    myPhotoId: spec.minePhotoId,
    theirPhotoId: spec.theirPhotoId,
    sentAt: spec.sentAt,
    myUri: null,
    theirUri: null,
    theirTopic: spec.theirTopic,
    theirEmotion: "calm",
  };
}

export function demoSentRippleThumbMine(row: SentRipple): ImageSource | null {
  const spec = DEMO_SENT_SPECS.find((s) => s.id === row.id);
  return spec ? bundledThumbAt(spec.thumbMine) : demoBundledThumbForPhotoId(row.myPhotoId);
}

export function demoSentRippleThumbTheirs(row: SentRipple): ImageSource | null {
  const spec = DEMO_SENT_SPECS.find((s) => s.id === row.id);
  return spec ? bundledThumbAt(spec.thumbTheirs) : demoBundledThumbForPhotoId(row.theirPhotoId);
}

export function mergeDemoSentRipples(sent: readonly SentRipple[]): SentRipple[] {
  if (!demoInboxBuildEnabled()) return [...sent];
  const live = sent.filter((s) => !isDemoSentRippleId(s.id));
  return sortSentSpecs([...DEMO_SENT_SPECS.map(sentFromSpec), ...live]);
}

function sortSentSpecs(rows: readonly SentRipple[]): SentRipple[] {
  return [...rows].sort((a, b) => {
    const ta = Date.parse(a.sentAt ?? "") || 0;
    const tb = Date.parse(b.sentAt ?? "") || 0;
    return tb - ta;
  });
}

function waveFromCaught(spec: DemoWaveSpec): Wave {
  return {
    id: spec.id,
    formedAt: spec.formedAt,
    startedByMe: spec.startedByMe,
    mine: {
      photoId: spec.minePhotoId,
      uri: null,
      countryCode: "GB",
      captureCountryCode: "GB",
      countrySource: "photo",
      takenAt: spec.formedAt,
    },
    theirs: {
      photoId: spec.theirPhotoId,
      uri: null,
      countryCode: "DE",
      captureCountryCode: "DE",
      countrySource: "photo",
      takenAt: spec.formedAt,
    },
  };
}

function offerFromSpec(spec: DemoOfferSpec): Offer {
  return {
    id: spec.id,
    myPhotoId: spec.minePhotoId,
    theirPhotoId: spec.theirPhotoId,
    createdAt: spec.createdAt,
    myUri: null,
    theirUri: null,
    theirEmotion: "joy",
    theirTopic: "coffee",
    theirCountryCode: "DE",
  };
}

function specForOffer(offerId: string): DemoOfferSpec | null {
  const bare = stripUiShotOfferPad(offerId);
  return DEMO_OFFER_SPECS.find((s) => s.id === bare) ?? null;
}

export function resolveDemoOffer(
  offerId: string,
  verdict: "accepted" | "dismissed",
): void {
  if (!demoInboxBuildEnabled()) return;
  if (!isDemoOfferId(offerId)) return;
  const bare = stripUiShotOfferPad(offerId);
  verdicts.set(bare, verdict);
  if (verdict === "accepted") {
    acceptedAt.set(bare, new Date().toISOString());
  } else {
    acceptedAt.delete(bare);
  }
}

export function resetDemoInboxForTests(): void {
  verdicts.clear();
  acceptedAt.clear();
  removedUploadIds.clear();
}

export function demoWaveIdForOffer(offerId: string): string | null {
  return specForOffer(offerId)?.waveId ?? null;
}

export function demoWaveAfterAccept(offerId: string): Wave | null {
  if (!demoInboxBuildEnabled()) return null;
  const bare = stripUiShotOfferPad(offerId);
  if (verdicts.get(bare) !== "accepted") return null;
  const spec = specForOffer(bare);
  if (!spec) return null;
  return {
    id: spec.waveId,
    formedAt: acceptedAt.get(bare) ?? spec.createdAt,
    startedByMe: false,
    mine: {
      photoId: spec.minePhotoId,
      uri: null,
      countryCode: "GB",
      captureCountryCode: "GB",
      countrySource: "photo",
      takenAt: spec.createdAt,
    },
    theirs: {
      photoId: spec.theirPhotoId,
      uri: null,
      countryCode: "DE",
      captureCountryCode: "DE",
      countrySource: "photo",
      takenAt: spec.createdAt,
    },
  };
}

export function demoWaveById(waveId: string): Wave | null {
  if (!demoInboxBuildEnabled()) return null;
  const caught = DEMO_CAUGHT_SPECS.find((s) => s.id === waveId);
  if (caught) return waveFromCaught(caught);
  for (const spec of DEMO_OFFER_SPECS) {
    if (spec.waveId === waveId && verdicts.get(spec.id) === "accepted") {
      return demoWaveAfterAccept(spec.id);
    }
  }
  return null;
}

export function mergeDemoInboxOffers(offers: readonly Offer[]): Offer[] {
  if (!demoInboxBuildEnabled()) return [...offers];
  const live = offers.filter((o) => !isDemoOfferId(o.id));
  const pending = DEMO_OFFER_SPECS.filter((s) => !verdicts.has(s.id)).map(offerFromSpec);
  return sortOffers([...pending, ...live]);
}

export function mergeDemoInboxWaves(waves: readonly Wave[]): Wave[] {
  if (!demoInboxBuildEnabled()) return [...waves];
  const existingIds = new Set(waves.map((w) => w.id));
  const existingPairs = new Set(waves.map((w) => wavePhotoPairKey(w)));
  // Preview-only caught fixtures use fixed morning timestamps. Once a mutual
  // Wave uses non-demo photos, injecting fixtures reorders the strip (server
  // mutualAt can be older than the fixture formedAt labels).
  const hasRealAccountWaves = waves.some(
    (w) => !isDemoPhotoId(w.mine.photoId) && !isDemoPhotoId(w.theirs.photoId),
  );
  const extra = hasRealAccountWaves
    ? []
    : DEMO_CAUGHT_SPECS.map(waveFromCaught).filter(
        (w) => !existingIds.has(w.id) && !existingPairs.has(wavePhotoPairKey(w)),
      );
  for (const w of extra) {
    existingIds.add(w.id);
    existingPairs.add(wavePhotoPairKey(w));
  }
  const accepted = DEMO_OFFER_SPECS.map((s) => demoWaveAfterAccept(s.id)).filter(
    (w): w is Wave =>
      w != null &&
      !existingIds.has(w.id) &&
      !existingPairs.has(wavePhotoPairKey(w)),
  );
  return sortWaves(
    dedupeWavesByPhotoPair(sortWaves([...waves, ...accepted, ...extra])),
  );
}

export function countDemoPendingOffers(): number {
  if (!demoInboxBuildEnabled()) return 0;
  return DEMO_OFFER_SPECS.filter((s) => !verdicts.has(s.id)).length;
}

/** Demo-only fixtures with no server waves — prefer AppState `newWaves` after merge. */
export function countDemoUnopenedWaves(seenWaveIds: readonly string[]): number {
  if (!demoInboxBuildEnabled()) return 0;
  return unseenWaves(mergeDemoInboxWaves([]), seenWaveIds, null).length;
}

/**
 * Unopened caught Waves for badge / heading — one pass over merged demo + live list
 * so an accepted demo Wave in `data.waves` is never counted twice.
 */
export function unopenedCaughtWaveCount(
  waves: readonly Wave[],
  seenWaveIds: readonly string[],
  baselineAt: string | null,
): number {
  const merged = demoInboxBuildEnabled() ? mergeDemoInboxWaves(waves) : waves;
  return unseenWaves(dedupeWavesByPhotoPair(merged), seenWaveIds, baselineAt).length;
}

export function demoInboxDefaultSeenWaveIds(): string[] {
  return demoInboxBuildEnabled() ? [DEMO_OPENED_WAVE_ID] : [];
}

export function demoOfferThumbMine(offer: Offer): ImageSource | null {
  const spec = specForOffer(offer.id);
  return spec ? bundledThumbAt(spec.thumbMine) : null;
}

export function demoOfferThumbTheirs(offer: Offer): ImageSource | null {
  const spec = specForOffer(offer.id);
  return spec ? bundledThumbAt(spec.thumbTheirs) : null;
}

export function demoWaveThumbMine(wave: Wave): ImageSource | null {
  const caught = DEMO_CAUGHT_SPECS.find((s) => s.id === wave.id);
  if (caught) return bundledThumbAt(caught.thumbMine);
  const fromOffer = DEMO_OFFER_SPECS.find((s) => s.waveId === wave.id);
  return fromOffer ? bundledThumbAt(fromOffer.thumbMine) : null;
}

export function demoWaveThumbTheirs(wave: Wave): ImageSource | null {
  const caught = DEMO_CAUGHT_SPECS.find((s) => s.id === wave.id);
  if (caught) return bundledThumbAt(caught.thumbTheirs);
  const fromOffer = DEMO_OFFER_SPECS.find((s) => s.waveId === wave.id);
  return fromOffer ? bundledThumbAt(fromOffer.thumbTheirs) : null;
}

/** Ceremony + share fallbacks when demo Waves keep null https uris (Waves tab uses the same bundle). */
export function demoWaveBundledThumb(
  wave: Pick<Wave, "id" | "mine" | "theirs">,
  side: "mine" | "theirs",
): ImageSource | null {
  if (!demoInboxBuildEnabled()) return null;
  const full = wave as Wave;
  const photoId = side === "mine" ? wave.mine.photoId : wave.theirs.photoId;
  const fromSpec = side === "mine" ? demoWaveThumbMine(full) : demoWaveThumbTheirs(full);
  return fromSpec ?? demoBundledThumbForPhotoId(photoId);
}

export function findOfferIncludingDemo(
  offers: readonly Offer[],
  offerId: string,
): Offer | null {
  const bare = stripUiShotOfferPad(offerId);
  const live = offers.find((o) => o.id === offerId) ?? offers.find((o) => o.id === bare);
  if (live) return live;
  if (!demoInboxBuildEnabled() || !isDemoOfferId(bare) || verdicts.has(bare)) return null;
  const spec = specForOffer(bare);
  return spec ? offerFromSpec(spec) : null;
}