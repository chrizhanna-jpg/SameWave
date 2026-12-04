/**
 * Discover kinship facts: each photo's date + location on its own row.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { kinshipFactsLines } from "../core/waveKinship";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");

test("kinshipFactsLines is You then Them — never a joined mid-entry string", () => {
  const lines = kinshipFactsLines({
    mineTakenAt: "2026-12-03T12:00:00+00:00",
    theirsTakenAt: "2026-12-02T09:00:00+00:00",
    mineCountryLabel: "United Kingdom",
    theirsCountryLabel: "United Kingdom",
  });
  assert.deepEqual(lines, [
    "3 Dec 2026 · United Kingdom",
    "2 Dec 2026 · United Kingdom",
  ]);
  assert.equal(lines.length, 2);
  // No single string that would wrap between date halves across sides.
  assert.equal(lines.join(" · ").includes("United Kingdom  ·  2 Dec"), false);
});

test("WaveKinshipDetails renders each fact with numberOfLines={1} + shrink/ellipsis", () => {
  const ui = readFileSync(path.join(root, "components/WaveKinshipDetails.tsx"), "utf8");
  assert.match(ui, /numberOfLines=\{1\}/);
  assert.match(ui, /adjustsFontSizeToFit/);
  assert.match(ui, /minimumFontScale/);
  assert.match(ui, /ellipsizeMode="tail"/);
  assert.match(ui, /factLines\.map/);
  assert.doesNotMatch(ui, /facts\s*\?\s*<Txt/);
});

test("Wave screen feeds kinshipFactsLines into WaveKinshipDetails", () => {
  const wave = readFileSync(path.join(root, "app/wave/[id].tsx"), "utf8");
  assert.match(wave, /kinshipFactsLines/);
  assert.match(wave, /facts=\{kinshipFacts\}/);
  assert.doesNotMatch(wave, /kinshipFactsLine\(/);
});
