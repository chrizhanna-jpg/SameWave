/**
 * Wave splash kinship — time-primary celebration tiers.
 *
 * Mission: everybody lives on the same planet. The biggest moment is two
 * people sharing the **same local calendar day** anywhere on Earth
 * ("Same day, same planet"). Country/continent only flavour within a time tier.
 *
 * Absolute tiers (trustworthy capture times only): minute (≤60s) → hour (≤1h).
 * Calendar tiers (closest first): day → week → calendar month → calendar quarter
 * (Jan–Mar / Apr–Jun / Jul–Sep / Oct–Dec) → calendar year.
 *
 * Local calendar day: offset ISO date prefix (`2026-06-15T…+01:00`); `Z` → UTC day.
 * Continents: `continentFor` (static country table in data/countries).
 */
import { continentFor, normalizeCountryCode } from "../data/countries";

export type PlaceTier = "planet" | "continent" | "country";
export type TimeTier = "minute" | "hour" | "year" | "quarter" | "month" | "week" | "day";

const HOUR_MS = 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;

export type WaveKinshipMoment = {
  takenAt: string | null | undefined;
  /** Real capture instant when known — not upload-time fallback. */
  capturedAt?: string | null | undefined;
  countryCode: string | null | undefined;
};

export type WaveKinship = {
  place: PlaceTier;
  time: TimeTier | null;
  /** Primary splash line — same day always foregrounds the planet. */
  headline: string;
  /** Optional quieter place nicety (tier name only, e.g. Same country). */
  placeNote: string | null;
  /**
   * When `time === "minute"` and both sides have trustworthy absolute times,
   * whole seconds between the two capture instants (1–60).
   */
  secondsBetween: number | null;
  /**
   * Visual / haptic weight. Time dominates:
   * minute ≈ 48–50, hour ≈ 43–45, day ≈ 40–43, week ≈ 30–33, month ≈ 20–23,
   * quarter ≈ 15–18, year ≈ 10–13, planet-only = 0.
   */
  intensity: number;
};

const TIME_BASE: Record<TimeTier, number> = {
  minute: 50,
  hour: 45,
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

const PLACE_LABEL: Record<PlaceTier, string> = {
  planet: "Same planet",
  continent: "Same continent",
  country: "Same country",
};

/** ISO carries an explicit zone (UTC `Z` or numeric offset) — safe for absolute gaps. */
export function hasExplicitTimeZone(iso: string): boolean {
  const trimmed = iso.trim();
  return /[zZ]$/.test(trimmed) || /[+-]\d{2}:\d{2}$/.test(trimmed) || /[+-]\d{4}$/.test(trimmed);
}

/**
 * Trustworthy absolute instant for minute/hour tiers.
 * Uses camera capture (`capturedAt`) or offset/UTC ISO — never upload fallback
 * or naive EXIF local strings without a zone.
 */
export function trustworthyAbsoluteMs(moment: WaveKinshipMoment): number | null {
  const captured = moment.capturedAt?.trim();
  if (captured) {
    const ms = Date.parse(captured);
    if (Number.isFinite(ms)) return ms;
  }
  const taken = moment.takenAt?.trim();
  if (taken && hasExplicitTimeZone(taken)) {
    const ms = Date.parse(taken);
    if (Number.isFinite(ms)) return ms;
  }
  return null;
}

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

function closestCalendarTime(dayA: string | null, dayB: string | null): TimeTier | null {
  if (!dayA || !dayB) return null;
  if (dayA === dayB) return "day";
  const weekA = isoWeekKey(dayA);
  const weekB = isoWeekKey(dayB);
  if (weekA && weekB && weekA === weekB) return "week";
  if (dayA.slice(0, 7) === dayB.slice(0, 7)) return "month";
  const quarterA = calendarQuarterKey(dayA);
  const quarterB = calendarQuarterKey(dayB);
  if (quarterA && quarterB && quarterA === quarterB) return "quarter";
  if (dayA.slice(0, 4) === dayB.slice(0, 4)) return "year";
  return null;
}

function absoluteTimeTier(
  a: WaveKinshipMoment,
  b: WaveKinshipMoment,
): { time: "minute" | "hour" | null; secondsBetween: number | null } {
  const ta = trustworthyAbsoluteMs(a);
  const tb = trustworthyAbsoluteMs(b);
  if (ta === null || tb === null) {
    return { time: null, secondsBetween: null };
  }
  const gap = Math.abs(ta - tb);
  if (gap <= MINUTE_MS) {
    const seconds = Math.max(1, Math.round(gap / 1000));
    return { time: "minute", secondsBetween: seconds };
  }
  if (gap <= HOUR_MS) {
    return { time: "hour", secondsBetween: null };
  }
  return { time: null, secondsBetween: null };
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

export function kinshipSecondsBetweenLine(kinship: Pick<WaveKinship, "time" | "secondsBetween">): string | null {
  if (kinship.time !== "minute" || kinship.secondsBetween == null) return null;
  const n = kinship.secondsBetween;
  if (n < 1) return null;
  return `${n} ${n === 1 ? "second" : "seconds"} between moments`;
}

export function waveKinship(a: WaveKinshipMoment, b: WaveKinshipMoment): WaveKinship {
  const place = closestPlace(a.countryCode, b.countryCode);
  const absolute = absoluteTimeTier(a, b);
  const calendarTime = closestCalendarTime(
    localCalendarDay(a.takenAt ?? a.capturedAt),
    localCalendarDay(b.takenAt ?? b.capturedAt),
  );
  const time: TimeTier | null = absolute.time ?? calendarTime;

  let headline: string;
  let placeNote: string | null = null;

  if (time === "minute") {
    headline = placeHeadline("Same minute", place);
    if (place !== "planet") placeNote = PLACE_LABEL[place];
  } else if (time === "hour") {
    headline = placeHeadline("Same hour", place);
    if (place !== "planet") placeNote = PLACE_LABEL[place];
  } else if (time === "day") {
    headline = "Same day, same planet!";
    if (place === "country") placeNote = PLACE_LABEL.country;
    else if (place === "continent") placeNote = PLACE_LABEL.continent;
  } else if (time === "week") {
    headline = placeHeadline("Same week", place);
  } else if (time === "month") {
    headline = placeHeadline("Same month", place);
  } else if (time === "quarter") {
    headline = placeHeadline("Same quarter", place);
  } else if (time === "year") {
    headline = placeHeadline("Same year", place);
  } else {
    headline = PLACE_LABEL.planet;
  }

  const intensity = (time ? TIME_BASE[time] : 0) + PLACE_BOOST[place];

  return {
    place,
    time,
    headline: capitalize(headline.replace(/^Same/, "Same")),
    placeNote,
    secondsBetween: absolute.secondsBetween,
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
  if (kinship.time === "minute" || kinship.time === "day") return "Heavy";
  if (
    kinship.time === "hour" ||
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