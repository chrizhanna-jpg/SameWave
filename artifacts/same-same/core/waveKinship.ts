/**
 * Wave pair kinship celebration tiers.
 *
 * Place (closest wins): country → continent → planet (always).
 * Time from each photo's local calendar date (offset ISO date prefix; `Z` → UTC day):
 * day → week → month → year (closest wins; null if unknown / different years).
 *
 * Headline joins the closest time + closest place ("Same week, same continent").
 * Same day + same country gets a bang. Intensity scales for the overlay burst.
 */
import { continentFor, normalizeCountryCode } from "../data/countries";

export type PlaceTier = "planet" | "continent" | "country";
export type TimeTier = "year" | "month" | "week" | "day";

export type WaveKinshipMoment = {
  takenAt: string | null | undefined;
  countryCode: string | null | undefined;
};

export type WaveKinship = {
  place: PlaceTier;
  time: TimeTier | null;
  /** Always set — at least "Same planet". */
  headline: string;
  /**
   * 0 = planet-only (gentle, no burst).
   * Higher = closer place/time. Max 6 = same day + same country.
   */
  intensity: number;
};

const PLACE_WORDS: Record<PlaceTier, string> = {
  planet: "same planet",
  continent: "same continent",
  country: "same country",
};

const TIME_WORDS: Record<TimeTier, string> = {
  year: "same year",
  month: "same month",
  week: "same week",
  day: "same day",
};

const PLACE_SCORE: Record<PlaceTier, number> = {
  planet: 0,
  continent: 1,
  country: 2,
};

const TIME_SCORE: Record<TimeTier, number> = {
  year: 1,
  month: 2,
  week: 3,
  day: 4,
};

/**
 * Local calendar day `YYYY-MM-DD`.
 * Offset / naive ISO → leading date (photo-local). Trailing `Z` → UTC day.
 */
export function localCalendarDay(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const trimmed = iso.trim();
  if (/^\d{4}-\d{2}-\d{2}T/.test(trimmed) && !/[zZ]$/.test(trimmed)) {
    return trimmed.slice(0, 10);
  }
  const ms = Date.parse(trimmed);
  if (!Number.isFinite(ms)) return null;
  return new Date(ms).toISOString().slice(0, 10);
}

/** ISO week key `YYYY-Www` from a local `YYYY-MM-DD` (UTC date parts). */
export function isoWeekKey(day: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const date = Number(m[3]);
  const utc = new Date(Date.UTC(year, month - 1, date));
  // ISO: Thursday-based week year.
  const dayNum = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
  const weekYear = utc.getUTCFullYear();
  const yearStart = new Date(Date.UTC(weekYear, 0, 1));
  const week = Math.ceil(((utc.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${weekYear}-W${String(week).padStart(2, "0")}`;
}

function closestTime(dayA: string | null, dayB: string | null): TimeTier | null {
  if (!dayA || !dayB) return null;
  if (dayA === dayB) return "day";
  const weekA = isoWeekKey(dayA);
  const weekB = isoWeekKey(dayB);
  if (weekA && weekB && weekA === weekB) return "week";
  if (dayA.slice(0, 7) === dayB.slice(0, 7)) return "month";
  if (dayA.slice(0, 4) === dayB.slice(0, 4)) return "year";
  return null;
}

function closestPlace(a: string | null | undefined, b: string | null | undefined): PlaceTier {
  const ca = normalizeCountryCode(a ?? null);
  const cb = normalizeCountryCode(b ?? null);
  if (ca && cb && ca === cb) return "country";
  const contA = continentFor(ca);
  const contB = continentFor(cb);
  if (contA && contB && contA === contB) return "continent";
  return "planet";
}

function sentence(parts: string[], bang = false): string {
  const joined = parts.join(", ");
  const base = joined.charAt(0).toUpperCase() + joined.slice(1);
  return bang ? `${base}!` : base;
}

export function waveKinship(a: WaveKinshipMoment, b: WaveKinshipMoment): WaveKinship {
  const place = closestPlace(a.countryCode, b.countryCode);
  const time = closestTime(localCalendarDay(a.takenAt), localCalendarDay(b.takenAt));

  const parts: string[] = [];
  if (time) parts.push(TIME_WORDS[time]);
  parts.push(PLACE_WORDS[place]);

  const bang = time === "day" && place === "country";
  const headline =
    time || place !== "planet"
      ? sentence(parts, bang)
      : "Same planet";

  const intensity = PLACE_SCORE[place] + (time ? TIME_SCORE[time] : 0);

  return { place, time, headline, intensity };
}

/** Burst / shimmer when more than gentle same-planet. */
export function kinshipShowsBurst(kinship: WaveKinship): boolean {
  return kinship.intensity >= 2;
}
