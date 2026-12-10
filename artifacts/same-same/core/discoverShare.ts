/**
 * Discover share: Sky card copy + text fallback for the OS sheet.
 * Never includes names, account details, or GPS coordinates.
 */
import { emotionDisplayLabel } from "../data/emotions";
import { topicDisplayLabel } from "../data/topics";
import { waveSplashCountryName } from "./waveSplashCountry";
import type { PlaceTier, TimeTier, WaveKinship } from "./waveKinship";
import { kinshipSecondsBetweenLine } from "./waveKinship";

/** Sky share card canvas — 4:5 at 1080×1350. */
export const DISCOVER_SHARE_CARD_W = 1080;
export const DISCOVER_SHARE_CARD_H = 1350;
/** Right photo column width (photos bleed top / right / bottom). */
export const DISCOVER_SHARE_PHOTO_W = 623;

/** Plain-text footer on the share card and in the OS share sheet fallback. */
export const DISCOVER_SHARE_TAGLINE = "Send a ripple, catch a wave.";

/** Home brand card tagline (two lines) — mirrored on the Sky share card under the logo. */
export const DISCOVER_SHARE_HOME_TAGLINE =
  "Someone, somewhere is\nhaving a similar moment.";

/** Widest Home tagline line on the share card (sets scale to ~logo width). */
export const DISCOVER_SHARE_HOME_TAGLINE_WIDE_LINE = "having a similar moment.";

/** `assets/images/icon.png` opaque pixels (512×512 asset space). */
export const DISCOVER_SHARE_ICON_OPAQUE_BOUNDS = {
  assetSize: 512,
  top: 59,
  left: 71,
  width: 370,
  height: 371,
} as const;

export type ShareCardIconVisibleMetrics = {
  visibleTopTrim: number;
  visibleWidth: number;
  visibleHeight: number;
  /** Distance from lockup top to opaque bottom, in scaled lockup px. */
  visibleBottomInLockup: number;
};

/** Opaque icon bounds for the centred BrandMark lockup at `layoutSize × lockupScale`. */
export function shareCardIconVisibleMetrics(
  layoutSize: number,
  lockupScale: number,
): ShareCardIconVisibleMetrics {
  const { assetSize, top, width, height } = DISCOVER_SHARE_ICON_OPAQUE_BOUNDS;
  const lockup = layoutSize * lockupScale;
  const unit = lockup / assetSize;
  return {
    visibleTopTrim: top * unit,
    visibleWidth: width * unit,
    visibleHeight: height * unit,
    visibleBottomInLockup: (top + height) * unit,
  };
}

/** Strapline body size on the share card (`SHARE_CARD_STRAPLINE_SCALE` = 1.5 in the component). */
export const SHARE_CARD_STRAPLINE_FONT_SIZE = Math.round(20 * 1.5);

const SHARE_CARD_HOME_TAGLINE_WIDTH_MIN = 0.98;
const SHARE_CARD_HOME_TAGLINE_WIDTH_MAX = 1;
/** Regular Inter at export scale (tuned for visible-icon width match). */
const SHARE_CARD_HOME_TAGLINE_CHAR_FACTOR = 0.545;
const SHARE_CARD_HOME_TAGLINE_WIDTH_TARGET = 0.99;
const SHARE_CARD_HOME_TAGLINE_TYPE_MIN = 17;
const SHARE_CARD_HOME_TAGLINE_TYPE_MAX = 34;

/** Inter regular/medium heuristic width for the Home tagline’s wide line. */
export function shareCardHomeTaglineMeasuredWidth(fontSize: number): number {
  return DISCOVER_SHARE_HOME_TAGLINE_WIDE_LINE.length * fontSize * SHARE_CARD_HOME_TAGLINE_CHAR_FACTOR;
}

/**
 * Size the wide tagline line to ~98–100% of the visible icon width (opaque bbox).
 */
export function shareCardHomeTaglineFontSize(visibleIconWidth: number): number {
  const wide = DISCOVER_SHARE_HOME_TAGLINE_WIDE_LINE;
  const widthAt = (px: number) => wide.length * px * SHARE_CARD_HOME_TAGLINE_CHAR_FACTOR;
  const ratioAt = (px: number) => widthAt(px) / visibleIconWidth;
  const preferred = SHARE_CARD_STRAPLINE_FONT_SIZE;

  const maxPx = Math.floor(
    (SHARE_CARD_HOME_TAGLINE_WIDTH_MAX * visibleIconWidth) /
      (wide.length * SHARE_CARD_HOME_TAGLINE_CHAR_FACTOR),
  );
  const minPx = Math.ceil(
    (SHARE_CARD_HOME_TAGLINE_WIDTH_MIN * visibleIconWidth) /
      (wide.length * SHARE_CARD_HOME_TAGLINE_CHAR_FACTOR),
  );

  if (
    preferred >= minPx &&
    preferred <= maxPx &&
    ratioAt(preferred) <= SHARE_CARD_HOME_TAGLINE_WIDTH_MAX
  ) {
    return preferred;
  }

  if (minPx > maxPx) {
    return Math.max(
      SHARE_CARD_HOME_TAGLINE_TYPE_MIN,
      Math.min(SHARE_CARD_HOME_TAGLINE_TYPE_MAX, maxPx),
    );
  }

  let best = minPx;
  let bestDist = Math.abs(ratioAt(minPx) - SHARE_CARD_HOME_TAGLINE_WIDTH_TARGET);
  for (let px = minPx; px <= maxPx; px++) {
    const dist = Math.abs(ratioAt(px) - SHARE_CARD_HOME_TAGLINE_WIDTH_TARGET);
    if (dist < bestDist || (dist === bestDist && Math.abs(px - preferred) < Math.abs(best - preferred))) {
      best = px;
      bestDist = dist;
    }
  }
  return best;
}

/** Feeling line colour on the Sky card. */
export const DISCOVER_SHARE_FEELING_COLOR = "#187346";
/** Closeness mid-line colour on the Sky card. */
export const DISCOVER_SHARE_CLOSENESS_COLOR = "#0E62D0";

/** Longest kinship hero on the share card — must fit one line in the text block. */
export const SHARE_CARD_CLOSENESS_LONGEST = "Same quarter. Same continent.";
const SHARE_CARD_CLOSENESS_TYPE_MAX = 30;
const SHARE_CARD_CLOSENESS_TYPE_MIN = 22;

/** Fit closeness copy in one line within `maxWidth` (bold Inter heuristic). */
export function shareCardClosenessFontSize(text: string, maxWidth: number): number {
  const probe =
    text.trim().length >= SHARE_CARD_CLOSENESS_LONGEST.length
      ? text.trim()
      : SHARE_CARD_CLOSENESS_LONGEST;
  const estimated = maxWidth / (probe.length * 0.54);
  return Math.max(
    SHARE_CARD_CLOSENESS_TYPE_MIN,
    Math.min(SHARE_CARD_CLOSENESS_TYPE_MAX, Math.floor(estimated)),
  );
}

export type DiscoverShareSideCopy = {
  /** CITY, COUNTRY in small caps — country only when city is unknown. */
  place: string | null;
  topic: string | null;
  /** Feeling display label (without the "feeling " prefix). */
  feeling: string | null;
};

export type DiscoverShareCopy = {
  /** Time + place closeness, e.g. "Same day. Same planet." — never feeling. */
  closeness: string;
  /** Under closeness when both captures are within a minute — text only. */
  secondsBetweenLine: string | null;
  tagline: string;
  mine: DiscoverShareSideCopy;
  theirs: DiscoverShareSideCopy;
  /**
   * Legacy fields kept for the plain-text share sheet / older call sites.
   * `headline` mirrors closeness; placeNote/facts stay empty on Sky cards.
   */
  headline: string;
  placeNote: string | null;
  facts: string | null;
};

const TIME_WORD: Record<TimeTier, string> = {
  minute: "Same minute",
  hour: "Same hour",
  day: "Same day",
  week: "Same week",
  month: "Same month",
  quarter: "Same quarter",
  year: "Same year",
};

const PLACE_WORD: Record<PlaceTier, string> = {
  country: "Same country",
  continent: "Same continent",
  planet: "Same planet",
};

/**
 * Mid-line closeness for the Sky card — app time + place tiers only.
 * Example: "Same day. Same planet." Never includes feeling.
 */
export function discoverShareClosenessLine(kinship: Pick<WaveKinship, "time" | "place">): string {
  const place = PLACE_WORD[kinship.place];
  if (!kinship.time) return place;
  return `${TIME_WORD[kinship.time]}. ${place}.`;
}

/** Small-caps place label: optional city + country, never exact GPS. */
export function discoverSharePlaceLabel(input: {
  city?: string | null;
  countryCode?: string | null;
  countryLabel?: string | null;
}): string | null {
  const country =
    input.countryLabel?.trim() ||
    waveSplashCountryName(input.countryCode) ||
    null;
  const city = input.city?.trim() || null;
  if (city && country) return `${city}, ${country}`.toUpperCase();
  if (country) return country.toUpperCase();
  if (city) return city.toUpperCase();
  return null;
}

export function discoverShareSideCopy(input: {
  city?: string | null;
  countryCode?: string | null;
  countryLabel?: string | null;
  topic?: string | null;
  emotion?: string | null;
}): DiscoverShareSideCopy {
  return {
    place: discoverSharePlaceLabel(input),
    topic: topicDisplayLabel(input.topic),
    feeling: emotionDisplayLabel(input.emotion),
  };
}

/** Build Sky card copy from kinship + both Wave sides. */
export function buildDiscoverShareCopy(input: {
  kinship: Pick<WaveKinship, "time" | "place" | "secondsBetween">;
  mine: {
    city?: string | null;
    countryCode?: string | null;
    countryLabel?: string | null;
    topic?: string | null;
    emotion?: string | null;
  };
  theirs: {
    city?: string | null;
    countryCode?: string | null;
    countryLabel?: string | null;
    topic?: string | null;
    emotion?: string | null;
  };
}): DiscoverShareCopy {
  const closeness = discoverShareClosenessLine(input.kinship);
  return {
    closeness,
    secondsBetweenLine: kinshipSecondsBetweenLine(input.kinship),
    tagline: DISCOVER_SHARE_TAGLINE,
    mine: discoverShareSideCopy(input.mine),
    theirs: discoverShareSideCopy(input.theirs),
    headline: closeness,
    placeNote: null,
    facts: null,
  };
}

/** Plain-text message (fallback when photos cannot be attached). */
export function discoverShareMessage(copy: DiscoverShareCopy): string {
  const parts = [copy.closeness.trim() || copy.headline.trim()];
  const mineBits = [copy.mine.place, copy.mine.topic, copy.mine.feeling && `feeling ${copy.mine.feeling}`]
    .filter(Boolean)
    .join(" · ");
  const theirsBits = [
    copy.theirs.place,
    copy.theirs.topic,
    copy.theirs.feeling && `feeling ${copy.theirs.feeling}`,
  ]
    .filter(Boolean)
    .join(" · ");
  if (mineBits) parts.push(mineBits);
  if (theirsBits) parts.push(theirsBits);
  if (copy.placeNote?.trim()) parts.push(copy.placeNote.trim());
  if (copy.facts?.trim()) parts.push(copy.facts.trim());
  parts.push(copy.tagline.trim() || DISCOVER_SHARE_TAGLINE);
  parts.push("Shared from SameWave");
  return parts.filter(Boolean).join("\n");
}

/**
 * Image share needs both Wave photos. If either is missing, callers fall back
 * to text-only Share.
 */
export function canShareDiscoverPhotos(
  mineUri: string | null | undefined,
  theirsUri: string | null | undefined,
): boolean {
  return Boolean(mineUri?.trim() && theirsUri?.trim());
}

export function isShareCancelError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const message = String((error as { message?: unknown }).message ?? "");
  return /cancel|dismiss/i.test(message);
}
