/**
 * Waves caught (0) with Make a wave / badge > 0 after a wave in the web sim
 * is expected when sample they-waved has not been armed and no mutual wave
 * exists on that phone. Arming moves preview offers into caught.
 */
import assert from "node:assert/strict";
import { test } from "node:test";

import { PREVIEW_OFFER_SPECS, withOptionalSampleOffers } from "../core/sampleOffers";
import {
  armSampleTheyWavedInCaught,
  buildWavesCaught,
  resetSampleTheyWavedInCaught,
} from "../core/waveCaught";

test("before arm: preview offers are Make-a-wave only (caught empty of samples)", () => {
  resetSampleTheyWavedInCaught();
  const offers = withOptionalSampleOffers([], { useSampleData: true });
  assert.ok(offers.length === 0 || offers.length === PREVIEW_OFFER_SPECS.length);
  // Product rule for sample: until armed, Waves caught ignores preview offers.
  const caughtBefore = buildWavesCaught({ waves: [], pendingOffers: offers });
  assert.equal(caughtBefore.length, 0);
});

test("after arm + pending preview offers: Waves caught is non-empty when samples on", () => {
  resetSampleTheyWavedInCaught();
  armSampleTheyWavedInCaught(true);
  const offers = withOptionalSampleOffers([], { useSampleData: true });
  const caught = buildWavesCaught({ waves: [], pendingOffers: offers });
  if (offers.length === 0) {
    assert.equal(caught.length, 0);
  } else {
    assert.ok(caught.length >= PREVIEW_OFFER_SPECS.length);
    assert.ok(caught.every((i) => i.kind === "they_waved"));
  }
  resetSampleTheyWavedInCaught();
});
