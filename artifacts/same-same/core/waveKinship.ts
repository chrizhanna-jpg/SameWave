/**
 * Wave splash kinship — time-primary celebration tiers.
 *
 * Mission: everybody lives on the same planet. The top beats are two people
 * sharing an absolute UTC hour anywhere on Earth ("Same hour, same planet"),
 * then the same local calendar day ("Same day, same planet"). Country/continent
 * only flavour within a time tier.
 *
 * Time tiers (closest first): hour → day → week → calendar month → calendar
 * quarter (Jan–Mar / Apr–Jun / Jul–Sep / Oct–Dec) → calendar year.
 *
 * Same hour: absolute UTC instants within 60 minutes (timezone-agnostic).
 * Missing or unparseable takenAt skips hour and falls back to calendar tiers.
 *
 * Local calendar day: offset ISO date prefix (`2026-06-15T…+01:00`); `Z` → UTC day.
 * Continents: `continentFor` (static country table in data/countries).
 */
import { continentFor, normalizeCountryCode } from "../data/countries";

export type PlaceTier = "planet" | "continent" | "country";
export type TimeTier = "year" | "quarter" | "month" | "week" | "day" | "hour";

export type WaveKinshipMoment = {
  takenAt: string | null | undefined;
  countryCode: string | null | undefined;
};

export type WaveKinship = {
  place: PlaceTier;
  time: TimeTier | null;
  /** Primary splash line — same hour / same day always foreground the planet. */
  headline: string;
  /** Optional quieter place nicety (e.g. same country under same-day planet). */
  placeNote: string | null;
  /**
   * Visual / haptic weight. Time dominates:
   * hour ≈ 50–53, day ≈ 40–43, week ≈ 30–33, month ≈ 20–23, quarter ≈ 15–18,
   * year ≈ 10–13, planet-only = 0.
   */
  intensity: number;
};

/** Absolute UTC window for Same hour (inclusive). */
export const SAME_HOUR_MS = 60 * 60 * 1000;

const TIME_BASE: Record<TimeTier, number> = {
  hour: 50,
  day: 40,
  week: 30,
  month: 20,
  quarter: 15,
  year: 10,
};

/** Modest flavour inside a time tier — never outranks a closer day. */
const PLACE_BOOST: Record<PlaceTier, number> = {
  planet: 0,
  continent: 2,
  country: 3,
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

/** ISO week key `YYYY-Www` from a local `YYYY-MM-DD`. */
export function isoWeekKey(day: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const date = Number(m[3]);
  const utc = new Date(Date.UTC(year, month - 1, date));
  const dayNum = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
  const weekYear = utc.getUTCFullYear();
  const yearStart = new Date(Date.UTC(weekYear, 0, 1));
  const week = Math.ceil(((utc.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${weekYear}-W${String(week).padStart(2, "0")}`;
}

/**
 * Calendar quarter key `YYYY-Qn` from a local `YYYY-MM-DD`.
 * Q1 Jan–Mar, Q2 Apr–Jun, Q3 Jul–Sep, Q4 Oct–Dec (same calendar year).
 */
export function calendarQuarterKey(day: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!m) return null;
  const year = m[1];
  const month = Number(m[2]);
  if (!month || month < 1 || month > 12) return null;
  const quarter = Math.floor((month - 1) / 3) + 1;
  return `${year}-Q${quarter}`;
}

/**
 * Absolute UTC ms from a takenAt ISO. Null when missing or unparseable
 * (untrusted) — callers fall back to calendar day/week/month tiers.
 */
export function absoluteTakenAtMs(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const trimmed = iso.trim();
  if (!trimmed) return null;
  const ms = Date.parse(trimmed);
  return Number.isFinite(ms) ? ms : null;
}

/** True when both times parse and |Δ| ≤ 60 minutes on the UTC timeline. */
export function sameAbsoluteHour(
  a: string | null | undefined,
  b: string | null | undefined,
): boolean {
  const ta = absoluteTakenAtMs(a);
  const tb = absoluteTakenAtMs(b);
  if (ta === null || tb === null) return false;
  return Math.abs(ta - tb) <= SAME_HOUR_MS;
}

function closestTime(dayA: string | null, dayB: string | null): TimeTier | null {
  if (!dayA || !dayB) return null;
  if (dayA === dayB) return "day";
  const weekA = isoWeekKey(dayA);
  const weekB = isoWeekKey(dayB);
  if (weekA && weekB && weekA === weekB) return "week";
  // Calendar month (YYYY-MM), not a rolling window.
  if (dayA.slice(0, 7) === dayB.slice(0, 7)) return "month";
  const quarterA = calendarQuarterKey(dayA);
  const quarterB = calendarQuarterKey(dayB);
  if (quarterA && quarterB && quarterA === quarterB) return "quarter";
  if (dayA.slice(0, 4) === dayB.slice(0, 4)) return "year";
  return null;
}

function placeHeadline(timeWord: string, place: PlaceTier): string {
  if (place === "country") return `${timeWord}, same country`;
  if (place === "continent") return `${timeWord}, same continent`;
  return `${timeWord}, same planet`;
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

function capitalize(line: string): string {
  return line.charAt(0).toUpperCase() + line.slice(1);
}

export function waveKinship(a: WaveKinshipMoment, b: WaveKinshipMoment): WaveKinship {
  const place = closestPlace(a.countryCode, b.countryCode);
  // Absolute UTC hour first; missing/unparseable takenAt falls through to days.
  const time: TimeTier | null = sameAbsoluteHour(a.takenAt, b.takenAt)
    ? "hour"
    : closestTime(localCalendarDay(a.takenAt), localCalendarDay(b.takenAt));

  let headline: string;
  let placeNote: string | null = null;

  if (time === "hour") {
    // Tightest beat — absolute UTC hour, still foreground the planet.
    headline = "Same hour, same planet!";
    if (place === "country") placeNote = "Same country too";
    else if (place === "continent") placeNote = "Same continent too";
  } else if (time === "day") {
    // Mission beat — always foreground the planet on same day.
    headline = "Same day, same planet!";
    if (place === "country") placeNote = "Same country too";
    else if (place === "continent") placeNote = "Same continent too";
  } else if (time === "week") {
    headline = placeHeadline("Same week", place);
  } else if (time === "month") {
    headline = placeHeadline("Same month", place);
  } else if (time === "quarter") {
    headline = placeHeadline("Same quarter", place);
  } else if (time === "year") {
    headline = placeHeadline("Same year", place);
  } else {
    headline = "Same planet";
  }

  const intensity = (time ? TIME_BASE[time] : 0) + PLACE_BOOST[place];

  return {
    place,
    time,
    headline: capitalize(headline.replace(/^Same/, "Same")),
    placeNote,
    intensity,
  };
}

/** Green+blue burst during splash when closer than gentle planet-only. */
export function kinshipShowsBurst(kinship: WaveKinship): boolean {
  return kinship.intensity >= TIME_BASE.year;
}

/** expo-haptics style name for splash — scaled by time tier. */
export function kinshipHapticStyle(
  kinship: WaveKinship,
): "Light" | "Medium" | "Heavy" {
  if (kinship.time === "hour" || kinship.time === "day") return "Heavy";
  if (
    kinship.time === "week" ||
    kinship.time === "month" ||
    kinship.time === "quarter"
  ) {
    return "Medium";
  }
  return "Light";
}

/**
 * Hold Wave splash wordmark + kinship copy after the reveal animation so the
 * headline is readable. Fade-in/out stay snappy; tap-to-skip still jumps ahead.
 */
export const KINSHIP_SPLASH_HOLD_MS = 3500;

const MONTH_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

/** Local calendar day as `20 Nov 2026` — null when missing/invalid. */
export function formatKinshipDay(iso: string | null | undefined): string | null {
  const day = localCalendarDay(iso);
  if (!day) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const date = Number(m[3]);
  if (!month || month < 1 || month > 12) return null;
  return `${date} ${MONTH_SHORT[month - 1]} ${year}`;
}

/** One side's quiet fact: `20 Nov 2026 · France` (or date / country alone). */
export function kinshipFactEntry(
  takenAt: string | null | undefined,
  countryLabel: string | null | undefined,
): string | null {
  const day = formatKinshipDay(takenAt);
  const country = countryLabel?.trim() || null;
  const parts = [day, country].filter(Boolean);
  return parts.length > 0 ? parts.join(" · ") : null;
}

/**
 * Quiet facts under Discover — You first, then Them, each on its own line.
 * Example entries: `["20 Nov 2026 · France", "20 Nov 2026 · Germany"]`
 */
export function kinshipFactsLines(input: {
  mineTakenAt: string | null | undefined;
  theirsTakenAt: string | null | undefined;
  mineCountryLabel: string | null | undefined;
  theirsCountryLabel: string | null | undefined;
}): string[] {
  const lines: string[] = [];
  const mine = kinshipFactEntry(input.mineTakenAt, input.mineCountryLabel);
  const theirs = kinshipFactEntry(input.theirsTakenAt, input.theirsCountryLabel);
  if (mine) lines.push(mine);
  if (theirs) lines.push(theirs);
  return lines;
}

/**
 * Newline-joined facts (You then Them). Prefer {@link kinshipFactsLines} for UI
 * so each entry can stay on one row with shrink/ellipsis.
 */
export function kinshipFactsLine(input: {
  mineTakenAt: string | null | undefined;
  theirsTakenAt: string | null | undefined;
  mineCountryLabel: string | null | undefined;
  theirsCountryLabel: string | null | undefined;
}): string | null {
  const lines = kinshipFactsLines(input);
  return lines.length > 0 ? lines.join("\n") : null;
}
