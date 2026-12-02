import assert from "node:assert/strict";
import { test } from "node:test";

import {
  LIBRARY_GPS_REQUIRED_MESSAGE,
  PHOTO_GPS_REQUIRED_MESSAGE,
  isApproximateCountrySource,
  isPhotoGpsRequiredError,
  libraryMissingGps,
  parseCaptureCountrySource,
  requireGpsCaptureCountry,
  resolveCaptureCountry,
} from "../core/captureCountry";
import { waveListPlace } from "../core/waveListMeta";

test("camera GPS → gps source; gallery coords → photo; none → fallback", () => {
  assert.deepEqual(
    resolveCaptureCountry({
      photoSource: "camera",
      hasCoords: false,
      locatedCountryCode: "FR",
      homeCountryCode: "GB",
    }),
    { captureCountryCode: "FR", captureCountrySource: "gps" },
  );
  assert.deepEqual(
    resolveCaptureCountry({
      photoSource: "library",
      hasCoords: true,
      locatedCountryCode: "IT",
      homeCountryCode: "GB",
    }),
    { captureCountryCode: "IT", captureCountrySource: "photo" },
  );
  assert.deepEqual(
    resolveCaptureCountry({
      photoSource: "camera",
      hasCoords: false,
      locatedCountryCode: null,
      homeCountryCode: "GB",
    }),
    { captureCountryCode: "GB", captureCountrySource: "fallback" },
  );
});

test("requireGpsCaptureCountry rejects missing location; never uses home", () => {
  assert.deepEqual(
    requireGpsCaptureCountry({
      photoSource: "camera",
      hasCoords: false,
      locatedCountryCode: "FR",
    }),
    { captureCountryCode: "FR", captureCountrySource: "gps" },
  );
  assert.deepEqual(
    requireGpsCaptureCountry({
      photoSource: "library",
      hasCoords: true,
      locatedCountryCode: "IT",
    }),
    { captureCountryCode: "IT", captureCountrySource: "photo" },
  );
  assert.throws(
    () =>
      requireGpsCaptureCountry({
        photoSource: "camera",
        hasCoords: false,
        locatedCountryCode: null,
      }),
    (error: unknown) =>
      isPhotoGpsRequiredError(error) && error.message === PHOTO_GPS_REQUIRED_MESSAGE,
  );
  assert.throws(
    () =>
      requireGpsCaptureCountry({
        photoSource: "library",
        hasCoords: false,
        locatedCountryCode: null,
      }),
    (error: unknown) => isPhotoGpsRequiredError(error),
  );
});

test("libraryMissingGps is true without coords (screenshots / stripped EXIF)", () => {
  assert.equal(libraryMissingGps(null), true);
  assert.equal(libraryMissingGps({ latitude: 51.5, longitude: -0.1 }), false);
});

test("LIBRARY_GPS_REQUIRED_MESSAGE tells users how to fix Android media location", () => {
  assert.match(LIBRARY_GPS_REQUIRED_MESSAGE, /media location/i);
  assert.match(LIBRARY_GPS_REQUIRED_MESSAGE, /Save location/);
  assert.notEqual(LIBRARY_GPS_REQUIRED_MESSAGE, PHOTO_GPS_REQUIRED_MESSAGE);
});

test("fallback is approximate; gps/photo are not", () => {
  assert.equal(isApproximateCountrySource("fallback"), true);
  assert.equal(isApproximateCountrySource("gps"), false);
  assert.equal(isApproximateCountrySource("photo"), false);
  assert.equal(isApproximateCountrySource(null), false);
});

test("parseCaptureCountrySource accepts only known values", () => {
  assert.equal(parseCaptureCountrySource("gps"), "gps");
  assert.equal(parseCaptureCountrySource("photo"), "photo");
  assert.equal(parseCaptureCountrySource("fallback"), "fallback");
  assert.equal(parseCaptureCountrySource("other"), null);
});

test("waveListPlace never uses city for fallback / approximate sides", () => {
  assert.equal(
    waveListPlace({ countryCode: "GB", city: "London", countrySource: "fallback" }),
    "United Kingdom",
  );
  assert.equal(
    waveListPlace({ countryCode: "GB", city: "London", approximate: true }),
    "United Kingdom",
  );
  assert.equal(
    waveListPlace({ countryCode: "GB", city: "London", countrySource: "gps" }),
    "London",
  );
});
