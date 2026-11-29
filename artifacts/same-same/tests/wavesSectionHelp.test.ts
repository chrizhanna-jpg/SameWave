/**
 * Waves tab section help — Make a wave / Waves caught explainers.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");
const wavesSrc = readFileSync(path.join(root, "app/(tabs)/waves.tsx"), "utf8");

test("Make a wave and Waves caught help copy matches Chris wording", () => {
  assert.match(
    wavesSrc,
    /MAKE_A_WAVE_HELP_BODY =\s*"When someone sends you a ripple, it appears here\. If you agree the moments match, you make a wave\."/,
  );
  assert.match(
    wavesSrc,
    /WAVES_CAUGHT_HELP_BODY =\s*"These are waves you’ve already made — times you and someone else both agreed your moments matched\."/,
  );
  assert.match(wavesSrc, /MAKE_A_WAVE_HELP_TITLE = "Make a wave"/);
  assert.match(wavesSrc, /WAVES_CAUGHT_HELP_TITLE = "Waves caught"/);
  assert.match(wavesSrc, /WAVES_SECTION_HELP_CLOSE = "Close"/);
});

test("each Waves section heading has an accessible help button", () => {
  assert.match(wavesSrc, /helpAccessibilityLabel="About Make a wave"/);
  assert.match(wavesSrc, /helpAccessibilityLabel="About Waves caught"/);
  assert.match(wavesSrc, /accessibilityLabel=\{helpAccessibilityLabel\}/);
  assert.match(wavesSrc, /onHelp=\{showMakeAWaveHelp\}/);
  assert.match(wavesSrc, /onHelp=\{showWavesCaughtHelp\}/);
  assert.match(wavesSrc, /Alert\.alert\(MAKE_A_WAVE_HELP_TITLE/);
  assert.match(wavesSrc, /Alert\.alert\(WAVES_CAUGHT_HELP_TITLE/);
  assert.match(wavesSrc, /name="help"/);
  // Help lives on SectionHeading — still present for empty states.
  assert.match(wavesSrc, /function SectionHeading/);
});
