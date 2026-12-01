/**
 * Waves caught = mutual Waves only (both agreed).
 * Pending Ripples received stay in Make a wave — closing Match must not
 * move them into Waves caught.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { buildWavesCaught, waveCaughtLabel } from "../core/waveCaught";
import type { Offer, Wave } from "../core/types";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");

test("buildWavesCaught is mutual Waves only — pending offers ignored", () => {
  const offer: Offer = {
    id: "preview-inbox-offer-1",
    myPhotoId: "mine",
    theirPhotoId: "theirs",
    createdAt: "2026-11-20T14:30:00.000Z",
  };
  const wave: Wave = {
    id: "w1",
    formedAt: "2026-11-21T10:00:00.000Z",
    mine: {
      photoId: "m2",
      uri: null,
      countryCode: "GB",
      takenAt: null,
    },
    theirs: {
      photoId: "t2",
      uri: null,
      countryCode: "NL",
      takenAt: null,
    },
  };
  const items = buildWavesCaught({ waves: [wave], pendingOffers: [offer] });
  assert.equal(items.length, 1);
  assert.ok(items.every((i) => i.kind === "mutual"));
  assert.ok(items.some((i) => i.waveId === wave.id));
  assert.ok(!items.some((i) => i.kind === "they_waved"));
  assert.equal(waveCaughtLabel("mutual"), "Mutual");
});

test("waveCaught module has no you-waved ledger", () => {
  const src = readFileSync(path.join(root, "core/waveCaught.ts"), "utf8");
  assert.doesNotMatch(src, /you_waved|recordYouWaved|listYouWaved|You waved/);
});

test("Match close from Waves does not accept or dismiss the offer", () => {
  const match = readFileSync(path.join(root, "app/match.tsx"), "utf8");
  const closeFn = match.slice(match.indexOf("const close = useCallback"));
  const closeBody = closeFn.slice(0, closeFn.indexOf("const advance = useCallback"));
  assert.match(closeBody, /fromWaves/);
  assert.match(closeBody, /router\.replace\("\/waves"\)|router\.replace\("\/\(tabs\)\/waves"\)/);
  assert.doesNotMatch(closeBody, /respondToOffer/);
});

test("Waves tab never arms pending Ripples into Waves caught", () => {
  const waves = readFileSync(path.join(root, "app/(tabs)/waves.tsx"), "utf8");
  assert.doesNotMatch(waves, /armSampleTheyWavedInCaught/);
  assert.doesNotMatch(waves, /showTheyInCaught/);
  assert.match(waves, /buildWavesCaught\(\{\s*waves:\s*mutualWaves/);
});
