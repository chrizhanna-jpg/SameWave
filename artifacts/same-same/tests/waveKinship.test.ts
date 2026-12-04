/**
 * Wave kinship place/time tiers — time-primary ranking.
 */
import assert from "node:assert/strict";
import { test } from "node:test";

import {
  formatKinshipDay,
  isoWeekKey,
  KINSHIP_SPLASH_HOLD_MS,
  kinshipFactEntry,
  kinshipFactsLine,
  kinshipFactsLines,
  kinshipHapticStyle,
  kinshipShowsBurst,
  localCalendarDay,
  waveKinship,
} from "../core/waveKinship";
import {
  PREVIEW_OFFER_SPECS,
  resetPreviewOfferResolution,
} from "../core/sampleOffers";
import { TEST_PHOTO_META } from "../assets/test-photos/fixtures";

test("localCalendarDay prefers offset-local date over UTC", () => {
  assert.equal(localCalendarDay("2026-06-15T18:00:00+01:00"), "2026-06-15");
  assert.equal(localCalendarDay("2026-06-15T23:30:00-04:00"), "2026-06-15");
  assert.equal(localCalendarDay("2026-06-15T22:00:00.000Z"), "2026-06-15");
  assert.equal(localCalendarDay(null), null);
});

test("isoWeekKey groups mid-June 2026 days together", () => {
  assert.equal(isoWeekKey("2026-06-15"), isoWeekKey("2026-06-18"));
  assert.notEqual(isoWeekKey("2026-06-15"), isoWeekKey("2026-06-28"));
});

test("kinship splash hold is long enough to read (~3–4s)", () => {
  assert.ok(KINSHIP_SPLASH_HOLD_MS >= 3000);
  assert.ok(KINSHIP_SPLASH_HOLD_MS <= 4000);
});

test("kinship facts format local days and country labels — You then Them, one line each", () => {
  assert.equal(formatKinshipDay("2026-11-20T14:30:00.000Z"), "20 Nov 2026");
  assert.equal(
    kinshipFactEntry("2026-12-03T10:00:00+00:00", "United Kingdom"),
    "3 Dec 2026 · United Kingdom",
  );
  assert.deepEqual(
    kinshipFactsLines({
      mineTakenAt: "2026-12-03T10:00:00+00:00",
      theirsTakenAt: "2026-12-02T18:00:00+00:00",
      mineCountryLabel: "United Kingdom",
      theirsCountryLabel: "United Kingdom",
    }),
    ["3 Dec 2026 · United Kingdom", "2 Dec 2026 · United Kingdom"],
  );
  // Newline-joined string keeps You-then-Them order (no mid-entry join).
  assert.equal(
    kinshipFactsLine({
      mineTakenAt: "2026-11-20T14:30:00+01:00",
      theirsTakenAt: "2026-11-20T18:00:00+01:00",
      mineCountryLabel: "France",
      theirsCountryLabel: "Germany",
    }),
    "20 Nov 2026 · France\n20 Nov 2026 · Germany",
  );
  assert.doesNotMatch(
    kinshipFactsLine({
      mineTakenAt: "2026-12-03T10:00:00+00:00",
      theirsTakenAt: "2026-12-02T18:00:00+00:00",
      mineCountryLabel: "United Kingdom",
      theirsCountryLabel: "United Kingdom",
    }) ?? "",
    /United Kingdom\s+·\s+2 Dec/,
  );
});

test("same day always headlines same planet and outranks country-only flavour", () => {
  const dayPlanet = waveKinship(
    { takenAt: "2026-06-15T12:35:00+01:00", countryCode: "FR" },
    { takenAt: "2026-06-15T18:00:00+01:00", countryCode: "DE" },
  );
  assert.equal(dayPlanet.time, "day");
  assert.equal(dayPlanet.headline, "Same day, same planet!");
  assert.equal(dayPlanet.placeNote, "Same continent too");
  assert.equal(kinshipHapticStyle(dayPlanet), "Heavy");
  assert.ok(dayPlanet.intensity >= 40);

  const dayCountry = waveKinship(
    { takenAt: "2026-06-15T12:00:00+01:00", countryCode: "GB" },
    { takenAt: "2026-06-15T12:00:45+01:00", countryCode: "GB" },
  );
  assert.equal(dayCountry.headline, "Same day, same planet!");
  assert.equal(dayCountry.placeNote, "Same country too");
  // Country is a nicety — still same day band, not a higher tier than day+planet.
  assert.ok(dayCountry.intensity - dayPlanet.intensity <= 3);

  const weekCountry = waveKinship(
    { takenAt: "2026-06-15T12:00:00-04:00", countryCode: "US" },
    { takenAt: "2026-06-16T09:00:00-07:00", countryCode: "US" },
  );
  assert.equal(weekCountry.headline, "Same week, same country");
  assert.ok(weekCountry.intensity < dayPlanet.intensity);

  const planetOnly = waveKinship(
    { takenAt: "2025-01-01T12:00:00+00:00", countryCode: "JP" },
    { takenAt: "2026-09-01T08:00:00+09:00", countryCode: "GB" },
  );
  assert.equal(planetOnly.headline, "Same planet");
  assert.equal(planetOnly.intensity, 0);
  assert.equal(kinshipShowsBurst(planetOnly), false);
  assert.equal(kinshipHapticStyle(planetOnly), "Light");
});

test("preview offer pairs cover several kinship tiers", () => {
  resetPreviewOfferResolution();
  const expected: Record<
    string,
    { place: string; time: string | null; headline: string; placeNote: string | null }
  > = {
    test_wave_kinship_same_day_planet: {
      place: "continent",
      time: "day",
      headline: "Same day, same planet!",
      placeNote: "Same continent too",
    },
    test_wave_kinship_same_day_country: {
      place: "country",
      time: "day",
      headline: "Same day, same planet!",
      placeNote: "Same country too",
    },
    test_wave_kinship_week_country: {
      place: "country",
      time: "week",
      headline: "Same week, same country",
      placeNote: null,
    },
    test_wave_kinship_month_continent: {
      place: "continent",
      time: "month",
      headline: "Same month, same continent",
      placeNote: null,
    },
    test_wave_kinship_year_planet: {
      place: "planet",
      time: "year",
      headline: "Same year, same planet",
      placeNote: null,
    },
    test_wave_kinship_week_continent: {
      place: "continent",
      time: "week",
      headline: "Same week, same continent",
      placeNote: null,
    },
    test_wave_kinship_week_planet: {
      place: "planet",
      time: "week",
      headline: "Same week, same planet",
      placeNote: null,
    },
  };

  const photoIds = PREVIEW_OFFER_SPECS.flatMap((s) => [s.minePhotoId, s.theirPhotoId]);
  assert.equal(new Set(photoIds).size, 14);

  for (const spec of PREVIEW_OFFER_SPECS) {
    const mine = TEST_PHOTO_META.find((m) => m.id === spec.minePhotoId)!;
    const theirs = TEST_PHOTO_META.find((m) => m.id === spec.theirPhotoId)!;
    const k = waveKinship(mine, theirs);
    const want = expected[spec.waveId];
    assert.ok(want, spec.waveId);
    assert.equal(k.place, want.place, spec.waveId);
    assert.equal(k.time, want.time, spec.waveId);
    assert.equal(k.headline, want.headline, spec.waveId);
    assert.equal(k.placeNote, want.placeNote, spec.waveId);
  }
});
