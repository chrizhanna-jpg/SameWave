import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  clearPlanetWaveCatalog,
  lookupPlanetWave,
  replacePlanetWaveCatalog,
} from "../core/planetWaveCatalog";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");

test("Planet catalog feeds Wave detail when the Wave is not in /echoes/mine", () => {
  const mapTab = readFileSync(path.join(root, "app/(tabs)/map.tsx"), "utf8");
  const waveScreen = readFileSync(path.join(root, "app/wave/[id].tsx"), "utf8");
  const httpBackend = readFileSync(path.join(root, "backend/http.ts"), "utf8");

  assert.match(mapTab, /replacePlanetWaveCatalog/);
  assert.match(waveScreen, /lookupPlanetWave/);
  assert.match(waveScreen, /getMutualWave/);
  assert.match(waveScreen, /viewerInWave/);
  assert.match(httpBackend, /\/echoes\/mutual\//);
});

test("planetWaveCatalog lookup by wave id", () => {
  clearPlanetWaveCatalog();
  const wave = {
    id: "echo-planet-1",
    formedAt: "2024-01-01T00:00:00.000Z",
    mine: {
      photoId: "p-low",
      uri: null,
      countryCode: "IE",
      captureCountryCode: "IE",
      countrySource: "exif" as const,
      takenAt: "2024-01-01T00:00:00.000Z",
      theme: null,
      emotion: null,
    },
    theirs: {
      photoId: "p-high",
      uri: null,
      countryCode: "GB",
      captureCountryCode: "GB",
      countrySource: "exif" as const,
      takenAt: "2024-01-01T00:00:00.000Z",
      theme: null,
      emotion: null,
    },
  };
  replacePlanetWaveCatalog([wave]);
  assert.equal(lookupPlanetWave("echo-planet-1")?.id, "echo-planet-1");
  assert.equal(lookupPlanetWave("missing"), undefined);
  clearPlanetWaveCatalog();
});