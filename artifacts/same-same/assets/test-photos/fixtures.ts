/**
 * Dev-only location/time metadata for sample Match + Waves-map fixtures.
 * No real people/places — synthetic coords. Required only when
 * EXPO_PUBLIC_TEST_PHOTOS=1 so production exports omit this module.
 */
import { matchBonuses, type MatchBonuses } from "@/core/bonuses";
import type { Wave } from "@/core/types";

import { SAMPLE_WAVE_ID_PREFIX } from "./sampleIds";

export type TestPhotoMeta = {
  id: string;
  file: string;
  /** Fake capture time with explicit offset (ISO 8601). */
  takenAt: string;
  countryCode: string;
  continent: string;
  lat: number;
  lng: number;
  /** Topic id from `data/topics` so Match can prefer same-topic samples. */
  theme: string;
  /** Emotion id from `data/emotions` — shown on Match, never with place. */
  emotion: string;
};

/**
 * Fourteen samples — varied topics/feelings for Match, plus GPS countries
 * GB / IE / AU / IN for preview map + Ripples. First eight keep the bonus
 * ladder; extras diversify the deck. Never uploaded to R2 / Neon.
 *
 * Anchor: 2026-06-15T12:00:00+01:00 in London.
 */
export const TEST_PHOTO_META: readonly TestPhotoMeta[] = [
  {
    id: "test_sample_01",
    file: "01-mountain-lake.jpg",
    takenAt: "2026-06-15T12:00:00+01:00", // London noon
    countryCode: "GB",
    continent: "europe",
    lat: 51.5074,
    lng: -0.1278,
    theme: "mountains",
    emotion: "calm",
  },
  {
    id: "test_sample_02",
    file: "02-coffee-hands.jpg",
    takenAt: "2026-06-15T12:00:45+01:00", // same minute
    countryCode: "GB",
    continent: "europe",
    lat: 51.515,
    lng: -0.12,
    theme: "coffee",
    emotion: "joy",
  },
  {
    id: "test_sample_03",
    file: "03-forest-path.jpg",
    takenAt: "2026-06-15T12:35:00+01:00", // same hour
    countryCode: "FR",
    continent: "europe",
    lat: 48.8566,
    lng: 2.3522,
    theme: "nature",
    emotion: "hope",
  },
  {
    id: "test_sample_04",
    file: "04-sunlit-hills.jpg",
    takenAt: "2026-06-15T18:00:00+01:00", // same day
    countryCode: "DE",
    continent: "europe",
    lat: 52.52,
    lng: 13.405,
    theme: "countryside",
    emotion: "gratitude",
  },
  {
    id: "test_sample_05",
    file: "05-foggy-hills.jpg",
    takenAt: "2026-06-17T10:00:00+01:00", // same week
    countryCode: "IT",
    continent: "europe",
    lat: 41.9028,
    lng: 12.4964,
    theme: "weather",
    emotion: "wonder",
  },
  {
    id: "test_sample_06",
    file: "06-starry-mountain.jpg",
    takenAt: "2026-06-28T09:00:00+01:00", // same month
    countryCode: "ES",
    continent: "europe",
    lat: 40.4168,
    lng: -3.7038,
    theme: "mountains",
    emotion: "lonely",
  },
  {
    id: "test_sample_07",
    file: "07-beach.jpg",
    takenAt: "2026-06-15T12:00:00-04:00", // same clock-ish, US
    countryCode: "US",
    continent: "americas",
    lat: 40.7128,
    lng: -74.006,
    theme: "beach",
    emotion: "joy",
  },
  {
    id: "test_sample_08",
    file: "08-ocean-wave.jpg",
    takenAt: "2026-09-01T08:00:00+10:00", // far in time — Sydney
    countryCode: "AU",
    continent: "oceania",
    lat: -33.8688,
    lng: 151.2093,
    theme: "beach",
    emotion: "calm",
  },
  {
    id: "test_sample_09",
    file: "09-street-food.jpg",
    takenAt: "2026-06-15T13:10:00+01:00",
    countryCode: "NL",
    continent: "europe",
    lat: 52.3676,
    lng: 4.9041,
    theme: "cooking",
    emotion: "joy",
  },
  {
    id: "test_sample_10",
    file: "10-city-bike.jpg",
    takenAt: "2026-06-15T13:12:00+01:00",
    countryCode: "NL",
    continent: "europe",
    lat: 52.37,
    lng: 4.89,
    theme: "city",
    emotion: "hope",
  },
  {
    id: "test_sample_11",
    file: "11-dog-park.jpg",
    takenAt: "2026-06-16T09:00:00-07:00",
    countryCode: "US",
    continent: "americas",
    lat: 37.7749,
    lng: -122.4194,
    theme: "pets",
    emotion: "joy",
  },
  {
    id: "test_sample_12",
    file: "12-night-neon.jpg",
    takenAt: "2026-06-16T21:30:00+05:30",
    countryCode: "IN",
    continent: "asia",
    lat: 28.6139,
    lng: 77.209,
    theme: "city",
    emotion: "wonder",
  },
  {
    id: "test_sample_13",
    file: "13-rain-street.jpg",
    takenAt: "2026-06-18T16:00:00+00:00",
    countryCode: "IE",
    continent: "europe",
    lat: 53.3498,
    lng: -6.2603,
    theme: "weather",
    emotion: "calm",
  },
  {
    id: "test_sample_14",
    file: "14-market-stall.jpg",
    takenAt: "2026-06-18T16:20:00+01:00",
    countryCode: "GB",
    continent: "europe",
    lat: 51.52,
    lng: -0.08,
    theme: "dinner",
    emotion: "gratitude",
  },
];

export type FixtureCaseId =
  | "same_minute"
  | "same_hour"
  | "same_day"
  | "same_week"
  | "same_month"
  | "same_country"
  | "same_continent"
  | "no_match";

export type FixturePair = {
  caseId: FixtureCaseId;
  /** Index into TEST_PHOTO_META (mine). */
  mine: number;
  /** Index into TEST_PHOTO_META (theirs). */
  theirs: number;
  /** Expected strongest time/place for the assertion. */
  expect: {
    strongestTime: MatchBonuses["strongestTime"];
    strongestPlace: MatchBonuses["strongestPlace"];
    headline: string | null;
  };
};

/** Pairs that exercise every requested case (mine is always index 0 where useful). */
export const FIXTURE_PAIRS: readonly FixturePair[] = [
  {
    caseId: "same_minute",
    mine: 0,
    theirs: 1,
    expect: { strongestTime: "hour", strongestPlace: "country", headline: "Same hour, same country" },
  },
  {
    caseId: "same_hour",
    mine: 0,
    theirs: 2,
    expect: { strongestTime: "hour", strongestPlace: "continent", headline: "Same hour, same continent" },
  },
  {
    caseId: "same_day",
    mine: 0,
    theirs: 3,
    expect: { strongestTime: "day", strongestPlace: "continent", headline: "Same day, same continent" },
  },
  {
    caseId: "same_week",
    mine: 0,
    theirs: 4,
    expect: { strongestTime: "week", strongestPlace: "continent", headline: "Same week, same continent" },
  },
  {
    caseId: "same_month",
    mine: 0,
    theirs: 5,
    expect: { strongestTime: "month", strongestPlace: "continent", headline: "Same month, same continent" },
  },
  {
    caseId: "same_country",
    mine: 0,
    theirs: 1,
    // same_minute pair also hits same_country — assert place includes country
    expect: { strongestTime: "hour", strongestPlace: "country", headline: "Same hour, same country" },
  },
  {
    caseId: "same_continent",
    mine: 0,
    theirs: 3,
    expect: { strongestTime: "day", strongestPlace: "continent", headline: "Same day, same continent" },
  },
  {
    caseId: "no_match",
    mine: 6,
    theirs: 7,
    expect: { strongestTime: null, strongestPlace: null, headline: null },
  },
];

export function momentFor(meta: TestPhotoMeta) {
  return { takenAt: meta.takenAt, countryCode: meta.countryCode };
}

export function bonusesForPair(pair: FixturePair): MatchBonuses {
  const mine = TEST_PHOTO_META[pair.mine]!;
  const theirs = TEST_PHOTO_META[pair.theirs]!;
  return matchBonuses(momentFor(mine), momentFor(theirs));
}

/** Synthetic Waves for the keepsake map when sample photos are enabled. */
export function sampleWavesForMap(): Wave[] {
  // One wave per unique case (skip duplicate same_country / same_continent entries).
  const seen = new Set<string>();
  const out: Wave[] = [];
  for (const pair of FIXTURE_PAIRS) {
    if (pair.caseId === "same_country" || pair.caseId === "same_continent") continue;
    const key = `${pair.mine}-${pair.theirs}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const mine = TEST_PHOTO_META[pair.mine]!;
    const theirs = TEST_PHOTO_META[pair.theirs]!;
    out.push({
      id: `${SAMPLE_WAVE_ID_PREFIX}${pair.caseId}`,
      formedAt: mine.takenAt,
      mine: {
        photoId: mine.id,
        uri: null, // filled by catalog when loading for UI
        countryCode: mine.countryCode,
        // Preview fixtures pretend GPS capture (library picks still lose GPS in Expo until build 58).
        countrySource: "gps",
        takenAt: mine.takenAt,
        lat: mine.lat,
        lng: mine.lng,
        theme: mine.theme,
        emotion: mine.emotion,
      },
      theirs: {
        photoId: theirs.id,
        uri: null,
        countryCode: theirs.countryCode,
        countrySource: "gps",
        takenAt: theirs.takenAt,
        lat: theirs.lat,
        lng: theirs.lng,
        theme: theirs.theme,
        emotion: theirs.emotion,
      },
    });
  }
  return out;
}

/** Lon/lat for map projection when country centroids are too coarse. */
export function sampleWaveEndpoints(waveId: string): {
  mine: { lng: number; lat: number };
  theirs: { lng: number; lat: number };
} | null {
  const pair = FIXTURE_PAIRS.find((p) => `${SAMPLE_WAVE_ID_PREFIX}${p.caseId}` === waveId);
  if (!pair) return null;
  const mine = TEST_PHOTO_META[pair.mine]!;
  const theirs = TEST_PHOTO_META[pair.theirs]!;
  return {
    mine: { lng: mine.lng, lat: mine.lat },
    theirs: { lng: theirs.lng, lat: theirs.lat },
  };
}
