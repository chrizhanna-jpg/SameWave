/**
 * Waves tab: pending Ripple count badge + unseen caught-Wave dot;
 * no auto-open ceremony on launch — push taps land on Waves.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import type { Wave } from "../core/types";
import { unseenWaves } from "../core/waves";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");

const wave = (id: string, formedAt: string | null): Wave => ({
  id,
  formedAt,
  mine: { photoId: `${id}-m`, uri: null, countryCode: "GB", takenAt: formedAt },
  theirs: { photoId: `${id}-t`, uri: null, countryCode: "FR", takenAt: formedAt },
});

const BASELINE = "2026-11-01T00:00:00Z";

test("unseenWaves (tab dot) skips seen ids and pre-baseline Waves", () => {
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

test("TabBar shows pending badge and a separate new-caught dot", () => {
  const bar = readFileSync(path.join(root, "components/TabBar.tsx"), "utf8");
  assert.match(bar, /badgeCount/);
  assert.match(bar, /withOptionalSampleOffers/);
  assert.match(bar, /newWaves/);
  assert.match(bar, /showNewCaughtDot/);
  assert.match(bar, /newCaughtDot/);
  assert.match(bar, /new Waves/);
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
