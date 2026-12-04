/**
 * Waves tab: one badge = pending Ripples + unseen caught Waves;
 * no auto-open ceremony on launch — push taps land on Waves.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import type { Wave } from "../core/types";
import { unseenWaves } from "../core/waves";
import {
  wavesTabBadgeCount,
  wavesTabBadgeLabel,
} from "../core/wavesTabBadge";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");

const wave = (id: string, formedAt: string | null): Wave => ({
  id,
  formedAt,
  mine: { photoId: `${id}-m`, uri: null, countryCode: "GB", takenAt: formedAt },
  theirs: { photoId: `${id}-t`, uri: null, countryCode: "FR", takenAt: formedAt },
});

const BASELINE = "2026-11-01T00:00:00Z";

test("unseenWaves skips seen ids and pre-baseline Waves", () => {
  const waves = [
    wave("old", "2026-10-01T00:00:00Z"),
    wave("seen", "2026-11-02T00:00:00Z"),
    wave("fresh", "2026-11-03T00:00:00Z"),
  ];
  assert.deepEqual(
    unseenWaves(waves, ["seen"], BASELINE).map((w) => w.id),
    ["fresh"],
  );
});

test("wavesTabBadgeCount sums pending Ripples and unseen caught Waves", () => {
  assert.equal(wavesTabBadgeCount(0, 0), 0);
  assert.equal(wavesTabBadgeCount(2, 0), 2);
  assert.equal(wavesTabBadgeCount(0, 3), 3);
  assert.equal(wavesTabBadgeCount(2, 3), 5);
  assert.equal(wavesTabBadgeCount(-1, 2), 2);
});

test("wavesTabBadgeLabel hides at 0 and caps at 99+", () => {
  assert.equal(wavesTabBadgeLabel(0), "");
  assert.equal(wavesTabBadgeLabel(1), "1");
  assert.equal(wavesTabBadgeLabel(9), "9");
  assert.equal(wavesTabBadgeLabel(10), "10");
  assert.equal(wavesTabBadgeLabel(99), "99");
  assert.equal(wavesTabBadgeLabel(100), "99+");
  assert.equal(wavesTabBadgeLabel(250), "99+");
});

test("TabBar uses one combined blue badge — no separate new-caught dot", () => {
  const bar = readFileSync(path.join(root, "components/TabBar.tsx"), "utf8");
  assert.match(bar, /wavesTabBadgeCount/);
  assert.match(bar, /wavesTabBadgeLabel/);
  assert.match(bar, /withOptionalSampleOffers/);
  assert.match(bar, /newWaves\.length/);
  assert.match(bar, /colors\.brandBlue/);
  assert.doesNotMatch(bar, /newCaughtDot|showNewCaughtDot/);
  assert.match(bar, /99\+/);
});

test("Waves headings use badge new-item counts; Account holds Waves made total", () => {
  const waves = readFileSync(path.join(root, "app/(tabs)/waves.tsx"), "utf8");
  assert.match(
    waves,
    /makeWaveCount = withOptionalSampleOffers\(offers,\s*\{\s*useSampleData,\s*\}\)\.length/,
  );
  assert.match(waves, /wavesCaughtCount = newWaves\.length/);
  const account = readFileSync(path.join(root, "app/account.tsx"), "utf8");
  assert.match(account, /WAVES_MADE_LABEL/);
  assert.match(account, /Waves made/);
  assert.match(account, /stripPreviewOnlyWaves\(waves,\s*samplesAvailable\)/);
  assert.match(account, /wavesMadeCount/);
});

test("Waves tab marks new caught Waves seen when tiles are shown", () => {
  const waves = readFileSync(path.join(root, "app/(tabs)/waves.tsx"), "utf8");
  assert.match(waves, /newWaves/);
  assert.match(waves, /markWaveSeen/);
  assert.match(waves, /useFocusEffect/);
  assert.match(waves, /for \(const id of ids\) markWaveSeen\(id\)/);
});

test("seenWaveIds persist across restarts via AppState storage", () => {
  const app = readFileSync(path.join(root, "state/AppState.tsx"), "utf8");
  assert.match(app, /seenWaveIds/);
  assert.match(app, /accountKey\(accountId, "seen"\)/);
  assert.match(app, /save\("seen"\)/);
  assert.match(app, /unseenWaves\(visibleWaves, data\.seenWaveIds/);
});

test("launch no longer auto-opens a Wave; push tap goes to Waves tab", () => {
  const layout = readFileSync(path.join(root, "app/_layout.tsx"), "utf8");
  assert.doesNotMatch(layout, /WaveArrivalHost/);
  assert.doesNotMatch(layout, /unrevealedWaves/);
  assert.doesNotMatch(layout, /REVEAL_AFTER_SPLASH/);
  assert.match(layout, /OpenWaveFromPush/);
  assert.match(layout, /router\.push\("\/\(tabs\)\/waves"\)/);
  assert.doesNotMatch(layout, /pathname:\s*"\/wave\/\[id\]"/);
});
