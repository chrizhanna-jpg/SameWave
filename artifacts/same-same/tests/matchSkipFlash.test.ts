/**
 * Build 89: Skip must not flash black or ghost the previous photo.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  BUILD_89_NO_SKIP_FLASH_MARKER,
  BOTTOM_CURRENT_LAYER_KEY,
  BOTTOM_OUTGOING_LAYER_KEY,
  bottomLayersWhenOutgoingToggles,
  currentBottomRemounts,
  passOutgoingOpacityOnFinish,
} from "../core/matchSkipFlash";

const here = path.dirname(fileURLToPath(import.meta.url));

function finishPassMorphSource(match: string): string {
  const start = match.indexOf("const finishPassMorph = useCallback(");
  const end = match.indexOf("const onIncomingSoftReady", start);
  return match.slice(start, end);
}

test("finishPassMorph leaves outgoing opacity at 0", () => {
  assert.equal(BUILD_89_NO_SKIP_FLASH_MARKER, "samewave-build-89-no-skip-flash");
  assert.equal(passOutgoingOpacityOnFinish(), 0);

  let opacity = 1;
  opacity = 0;
  const finished = passOutgoingOpacityOnFinish();
  if (finished !== 0) opacity = finished;
  assert.equal(opacity, 0);

  const match = readFileSync(path.join(here, "../app/match.tsx"), "utf8");
  const finish = finishPassMorphSource(match);
  assert.doesNotMatch(finish, /passOutgoingOpacity\.setValue\(1\)/);
  assert.match(match, /passOutgoingOpacity\.setValue\(1\)/);
  const hold = match.slice(
    match.indexOf("const beginPassHold"),
    match.indexOf("const finishPassMorph"),
  );
  assert.match(hold, /passOutgoingOpacity\.setValue\(1\)/);
});

test("WaveJoin keeps the current bottom layer mounted when outgoing toggles", () => {
  assert.equal(currentBottomRemounts(false, true), false);
  assert.equal(currentBottomRemounts(true, false), false);
  const idle = bottomLayersWhenOutgoingToggles(false);
  const skipping = bottomLayersWhenOutgoingToggles(true);
  assert.equal(idle.outgoingMounted, true);
  assert.equal(skipping.outgoingMounted, true);
  assert.equal(idle.currentKey, skipping.currentKey);
  assert.equal(idle.outgoingKey, BOTTOM_OUTGOING_LAYER_KEY);
  assert.equal(idle.currentKey, BOTTOM_CURRENT_LAYER_KEY);

  const join = readFileSync(path.join(here, "../components/WaveJoin.tsx"), "utf8");
  const bottom = join.slice(join.indexOf("styles.bottomBox"), join.indexOf("styles.topBox"));
  const outgoingAt = bottom.indexOf("BOTTOM_OUTGOING_LAYER_KEY");
  const currentCount = bottom.split("BOTTOM_CURRENT_LAYER_KEY").length - 1;
  assert.equal(currentCount, 3);
  assert.ok(outgoingAt >= 0);
  const animatedAt = bottom.indexOf("<Animated.View");
  const photoTernary = bottom.indexOf("{bottomOutgoing ?");
  assert.ok(animatedAt >= 0 && animatedAt < photoTernary);
  assert.match(bottom, /pointerEvents="none"/);
  assert.match(bottom, /bottomOutgoing \? bottomOutgoingOpacity : 0/);
});
