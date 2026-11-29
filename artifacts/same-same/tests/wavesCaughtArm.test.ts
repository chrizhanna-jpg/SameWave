/**
 * Waves caught is mutual-only. Pending preview Ripples stay in Make a wave
 * even if the old sample arm helpers are called — closing Match must not
 * move Ripples received into Waves caught.
 */
import assert from "node:assert/strict";
import { test } from "node:test";

import { PREVIEW_OFFER_SPECS, withOptionalSampleOffers } from "../core/sampleOffers";
import {
  armSampleTheyWavedInCaught,
  buildWavesCaught,
  resetSampleTheyWavedInCaught,
} from "../core/waveCaught";

test("pending preview offers never appear in Waves caught", () => {
  resetSampleTheyWavedInCaught();
  const offers = withOptionalSampleOffers([], { useSampleData: true });
  assert.ok(offers.length === 0 || offers.length === PREVIEW_OFFER_SPECS.length);
  const caughtBefore = buildWavesCaught({ waves: [], pendingOffers: offers });
  assert.equal(caughtBefore.length, 0);

  armSampleTheyWavedInCaught(true);
  const caughtAfter = buildWavesCaught({ waves: [], pendingOffers: offers });
  assert.equal(caughtAfter.length, 0);
  resetSampleTheyWavedInCaught();
});
