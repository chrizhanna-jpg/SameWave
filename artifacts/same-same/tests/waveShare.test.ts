import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import type { Wave } from "../core/types";
import {
  buildWaveShareCopy,
  isShareableWaveId,
} from "../core/waveShare";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");

function sampleWave(over: Partial<Wave> & { id?: string } = {}): Wave {
  return {
    id: over.id ?? "wave_live_abc",
    formedAt: "2026-06-15T12:00:00.000Z",
    mine: {
      photoId: "p_mine",
      uri: "file://mine.jpg",
      countryCode: "FR",
      captureCountryCode: "FR",
      takenAt: "2026-06-15T10:00:00+02:00",
      theme: "coffee",
      emotion: "calm",
      ...over.mine,
    },
    theirs: {
      photoId: "p_theirs",
      uri: "https://x/theirs.jpg",
      countryCode: "JP",
      captureCountryCode: "JP",
      takenAt: "2026-06-15T18:00:00+09:00",
      theme: "family",
      emotion: "hope",
      ...over.theirs,
    },
    ...over,
  };
}

test("isShareableWaveId allows real Waves and blocks fixtures", () => {
  assert.equal(isShareableWaveId("wave_abc"), true);
  assert.equal(isShareableWaveId("echo_123"), true);
  assert.equal(isShareableWaveId("test_wave_kinship_same_day_planet"), false);
  assert.equal(isShareableWaveId("test_sample_1"), false);
  assert.equal(isShareableWaveId(""), false);
  assert.equal(isShareableWaveId(null), false);
});

test("buildWaveShareCopy uses Wave themes, feelings, places, closeness", () => {
  const copy = buildWaveShareCopy(sampleWave());
  assert.ok(copy);
  assert.equal(copy!.closeness, "Same day. Same planet.");
  assert.equal(copy!.mine.place, "FRANCE");
  assert.equal(copy!.theirs.place, "JAPAN");
  assert.equal(copy!.mine.topic, "Coffee & tea");
  assert.equal(copy!.mine.feeling, "Calm");
  assert.equal(copy!.theirs.topic, "Family");
  assert.equal(copy!.theirs.feeling, "Hopeful");
  assert.doesNotMatch(JSON.stringify(copy), /latitude|longitude|GPS|@|account/i);
});

test("buildWaveShareCopy returns null for sample Waves", () => {
  assert.equal(
    buildWaveShareCopy(sampleWave({ id: "test_wave_kinship_same_day_planet" })),
    null,
  );
});

test("buildWaveShareCopy prefers overrides for topic and feeling", () => {
  const copy = buildWaveShareCopy(sampleWave(), {
    mine: { topic: "books", emotion: "joy", countryLabel: "France" },
    theirs: { topic: "music", emotion: "calm" },
  });
  assert.ok(copy);
  assert.equal(copy!.mine.topic, "Books");
  assert.equal(copy!.mine.feeling, "Happy");
  assert.equal(copy!.theirs.topic, "Music");
  assert.equal(copy!.theirs.feeling, "Calm");
});

test("Waves list long-press share uses Sky card for real mutual Waves", () => {
  const waves = readFileSync(path.join(root, "app/(tabs)/waves.tsx"), "utf8");
  assert.match(waves, /buildWaveShareCopy/);
  assert.match(waves, /isShareableWaveId/);
  assert.match(waves, /shareDiscoverCard/);
  assert.match(waves, /DiscoverShareCard/);
  assert.match(waves, /onLongPress=\{onShare\}/);
  assert.match(waves, /onShareCaught/);
  assert.match(waves, /Long press shares this Wave/);
});

test("Wave pair screen Share is gated to real Waves and chrome-only", () => {
  const wave = readFileSync(path.join(root, "app/wave/[id].tsx"), "utf8");
  assert.match(wave, /isShareableWaveId\(wave\.id\)/);
  assert.match(wave, /buildWaveShareCopy\(wave/);
  assert.match(wave, /\{chrome \? \([\s\S]*accessibilityLabel="Share"/);
  assert.doesNotMatch(wave, /Share discovery/);
  assert.doesNotMatch(wave, /label=\{shareBusy \? "Sharing…" : "Share"\}/);
});
