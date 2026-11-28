/**
 * Waves caught = only "they waved on your ripple" (pending + mutual).
 * Chris waving on someone else's photo never appears in his caught list.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  armSampleTheyWavedInCaught,
  buildWavesCaught,
  resetSampleTheyWavedInCaught,
  waveCaughtLabel,
} from "../core/waveCaught";
import type { Offer, Wave } from "../core/types";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");

test("buildWavesCaught includes they_waved offers and mutual waves only", () => {
  resetSampleTheyWavedInCaught();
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
  assert.equal(items.length, 2);
  assert.ok(items.some((i) => i.kind === "they_waved" && i.offerId === offer.id));
  assert.ok(items.some((i) => i.kind === "mutual" && i.waveId === wave.id));
  assert.ok(!items.some((i) => (i as { kind: string }).kind === "you_waved"));
  assert.equal(waveCaughtLabel("they_waved"), "They waved");
  assert.equal(waveCaughtLabel("mutual"), "Mutual");
});

test("waveCaught module has no you-waved ledger", () => {
  const src = readFileSync(path.join(root, "core/waveCaught.ts"), "utf8");
  assert.doesNotMatch(src, /you_waved|recordYouWaved|listYouWaved|You waved/);
  assert.match(src, /they_waved/);
  assert.match(src, /armSampleTheyWavedInCaught/);
  armSampleTheyWavedInCaught(true);
  resetSampleTheyWavedInCaught();
});

test("Match does not record you-waved into Waves caught", () => {
  const match = readFileSync(path.join(root, "app/match.tsx"), "utf8");
  assert.doesNotMatch(match, /recordYouWaved|clearYouWavedForPair/);
  assert.match(match, /does not land in his Waves caught|advance\(current\.id\)/);
});
