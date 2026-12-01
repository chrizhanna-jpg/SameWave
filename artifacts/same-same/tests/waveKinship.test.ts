/**
 * Wave kinship place/time tiers and headlines.
 */
import assert from "node:assert/strict";
import { test } from "node:test";

import {
  isoWeekKey,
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

test("waveKinship tiers: day+country is max; planet-only is gentle", () => {
  const both = waveKinship(
    { takenAt: "2026-06-15T12:00:00+01:00", countryCode: "GB" },
    { takenAt: "2026-06-15T12:00:45+01:00", countryCode: "GB" },
  );
  assert.equal(both.place, "country");
  assert.equal(both.time, "day");
  assert.equal(both.headline, "Same day, same country!");
  assert.equal(both.intensity, 6);
  assert.equal(kinshipShowsBurst(both), true);

  const dayContinent = waveKinship(
    { takenAt: "2026-06-15T12:35:00+01:00", countryCode: "FR" },
    { takenAt: "2026-06-15T18:00:00+01:00", countryCode: "DE" },
  );
  assert.equal(dayContinent.headline, "Same day, same continent");
  assert.equal(kinshipShowsBurst(dayContinent), true);

  const weekCountry = waveKinship(
    { takenAt: "2026-06-15T12:00:00-04:00", countryCode: "US" },
    { takenAt: "2026-06-16T09:00:00-07:00", countryCode: "US" },
  );
  assert.equal(weekCountry.time, "week");
  assert.equal(weekCountry.place, "country");
  assert.equal(weekCountry.headline, "Same week, same country");

  const yearPlanet = waveKinship(
    { takenAt: "2026-09-01T08:00:00+09:00", countryCode: "JP" },
    { takenAt: "2026-06-18T16:20:00+01:00", countryCode: "GB" },
  );
  assert.equal(yearPlanet.time, "year");
  assert.equal(yearPlanet.place, "planet");
  assert.equal(yearPlanet.headline, "Same year, same planet");

  const planetOnly = waveKinship(
    { takenAt: "2025-01-01T12:00:00+00:00", countryCode: "JP" },
    { takenAt: "2026-09-01T08:00:00+09:00", countryCode: "GB" },
  );
  assert.equal(planetOnly.time, null);
  assert.equal(planetOnly.place, "planet");
  assert.equal(planetOnly.headline, "Same planet");
  assert.equal(planetOnly.intensity, 0);
  assert.equal(kinshipShowsBurst(planetOnly), false);
});

test("preview offer pairs cover several kinship tiers", () => {
  resetPreviewOfferResolution();
  const expected: Record<string, { place: string; time: string | null; headline: string }> = {
    test_wave_kinship_both: {
      place: "country",
      time: "day",
      headline: "Same day, same country!",
    },
    test_wave_kinship_same_day: {
      place: "continent",
      time: "day",
      headline: "Same day, same continent",
    },
    test_wave_kinship_week_country: {
      place: "country",
      time: "week",
      headline: "Same week, same country",
    },
    test_wave_kinship_month_continent: {
      place: "continent",
      time: "month",
      headline: "Same month, same continent",
    },
    test_wave_kinship_year_planet: {
      place: "planet",
      time: "year",
      headline: "Same year, same planet",
    },
    test_wave_kinship_week_continent: {
      place: "continent",
      time: "week",
      headline: "Same week, same continent",
    },
    test_wave_kinship_week_planet: {
      place: "planet",
      time: "week",
      headline: "Same week, same planet",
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
  }
});
