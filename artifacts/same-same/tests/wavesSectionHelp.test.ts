/**
 * Waves tab section help — Making Waves / Waves explainers.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");
const wavesSrc = readFileSync(path.join(root, "app/(tabs)/waves.tsx"), "utf8");

test("Making Waves and Waves help copy matches Chris wording", () => {
  assert.match(
    wavesSrc,
    /MAKE_A_WAVE_HELP_BODY =\s*"When someone sends you a ripple, it appears here\. If you agree the moments match, you make a wave\."/,
  );
  assert.match(
    wavesSrc,
    /WAVES_CAUGHT_HELP_BODY =\s*"These are waves you’ve already made — times you and someone else both agreed your moments matched\."/,
  );
  assert.match(wavesSrc, /MAKE_A_WAVE_HELP_TITLE = "Making Waves"/);
  assert.match(wavesSrc, /WAVES_CAUGHT_HELP_TITLE = "Waves"/);
  assert.match(wavesSrc, /WAVES_SECTION_HELP_CLOSE = SECTION_HELP_CLOSE/);
});

test("each Waves section heading has an accessible help button and modal", () => {
  assert.match(wavesSrc, /helpAccessibilityLabel="About Making Waves"/);
  assert.match(wavesSrc, /helpAccessibilityLabel="About Waves"/);
  assert.match(wavesSrc, /SectionHelpButton/);
  assert.match(wavesSrc, /accessibilityLabel=\{helpAccessibilityLabel\}/);
  assert.match(wavesSrc, /setSectionHelp\("make"\)/);
  assert.match(wavesSrc, /setSectionHelp\("caught"\)/);
  assert.match(wavesSrc, /SectionHelpModal/);
  assert.match(wavesSrc, /SECTION_HELP_CLOSE/);
  // Help lives on SectionHeading — still present for empty states.
  assert.match(wavesSrc, /function SectionHeading/);
  const help = readFileSync(path.join(root, "components/SectionHelp.tsx"), "utf8");
  assert.match(help, /name="help"/);
  assert.match(help, /SECTION_HELP_CLOSE = "Close"/);
});
