import assert from "node:assert/strict";
import { test } from "node:test";

import {
  waveSplashCountryName,
  waveSplashCountryPair,
} from "../core/waveSplashCountry";

test("maps ISO codes to full country names (never the code)", () => {
  assert.equal(waveSplashCountryName("GB"), "United Kingdom");
  assert.equal(waveSplashCountryName("jp"), "Japan");
  assert.equal(waveSplashCountryName("US"), "United States");
  assert.notEqual(waveSplashCountryName("GB"), "GB");
});

test("long official names stay readable full strings", () => {
  assert.equal(waveSplashCountryName("BA"), "Bosnia and Herzegovina");
  assert.equal(waveSplashCountryName("PG"), "Papua New Guinea");
  assert.equal(waveSplashCountryName("AE"), "United Arab Emirates");
  assert.ok((waveSplashCountryName("BA") ?? "").length > 12);
});

test("same-country pair repeats the full name on both sides", () => {
  const pair = waveSplashCountryPair({
    mineCaptureCountryCode: "GB",
    theirsCaptureCountryCode: "GB",
  });
  assert.equal(pair.mine, "United Kingdom");
  assert.equal(pair.theirs, "United Kingdom");
  assert.equal(pair.mine, pair.theirs);
});

test("distinct capture countries stay distinct on the splash", () => {
  const pair = waveSplashCountryPair({
    mineCaptureCountryCode: "GB",
    theirsCaptureCountryCode: "ES",
  });
  assert.equal(pair.mine, "United Kingdom");
  assert.equal(pair.theirs, "Spain");
});

test("missing capture country yields null (no home fallback, no Somewhere)", () => {
  assert.equal(waveSplashCountryName(null), null);
  assert.equal(waveSplashCountryName(undefined), null);
  assert.equal(waveSplashCountryName(""), null);
  assert.equal(waveSplashCountryName("XX"), null);
  const pair = waveSplashCountryPair({
    mineCaptureCountryCode: "FR",
    theirsCaptureCountryCode: null,
  });
  assert.equal(pair.mine, "France");
  assert.equal(pair.theirs, null);
});

test("Wave screen: countries only in Discover sheet, never on photos/splash", () => {
  const { readFileSync } = require("node:fs") as typeof import("node:fs");
  const { fileURLToPath } = require("node:url") as typeof import("node:url");
  const path = require("node:path") as typeof import("node:path");
  const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
  const wave = readFileSync(path.join(root, "app/wave/[id].tsx"), "utf8");
  assert.match(wave, /waveSplashCountryPair/);
  assert.match(wave, /sheetCountries/);
  // No photo overlay / splash country block.
  assert.doesNotMatch(wave, /accessibilityLabel="Photo countries"/);
  assert.doesNotMatch(wave, /countriesOpacity/);
  assert.doesNotMatch(wave, /splashCountriesWrap/);
  // Discover Side uses capture labels.
  assert.match(wave, /countryLabel=\{sheetCountries\.mine\}/);
  assert.match(wave, /countryLabel=\{sheetCountries\.theirs\}/);
  assert.doesNotMatch(wave, /place \?\? ["']Somewhere["']/);
  assert.doesNotMatch(wave, /country=\{wave\.(mine|theirs)\.countryCode\}/);
  // Wordmark has no country children.
  assert.match(wave, /<WaveSplashWordmark\s*\/>/);
});
