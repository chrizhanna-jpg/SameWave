/**
 * Forest theme — surfaces/chrome tokens; logo blues kept as accents.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { colors } from "../theme";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");

test("forest surface tokens match Chris palette", () => {
  assert.equal(colors.background, "#F3EFE4"); // Linen cream
  assert.equal(colors.surface, "#E6EBE0"); // Pale moss
  assert.equal(colors.softAccent, "#D5E0C8"); // Sunlit sage
  assert.equal(colors.niceGreen, "#D5E0C8"); // Nice green (named token for title boxes)
  assert.equal(colors.waterMuted, "#7A8C70"); // Fern
  assert.equal(colors.textSecondary, "#6A635A"); // Driftwood
  assert.equal(colors.textPrimary, "#3C3934"); // Soft bark
  assert.equal(colors.ink, "#3C3934");
});

test("logo blues stay as accents", () => {
  assert.equal(colors.brandBlue, "#28A0F8"); // Wave blue
  assert.equal(colors.waterMid, "#45B4FC"); // Logo sky
  assert.equal(colors.rippleHeading, "#1068E9"); // Deep water
  assert.equal(colors.waveHeading, "#1068E9");
  assert.equal(colors.logoWaveGreen, "#5EE194"); // glyph green ribbon
});

test("Frost and Button soft use forest fills", () => {
  const frost = readFileSync(path.join(root, "components/Frost.tsx"), "utf8");
  const button = readFileSync(path.join(root, "components/Button.tsx"), "utf8");
  assert.match(frost, /243,\s*239,\s*228/); // linen cream rgba
  assert.match(frost, /230,\s*235,\s*224/); // pale moss bar
  assert.match(button, /soft:\s*\{[\s\S]*backgroundColor:\s*colors\.softAccent/);
  assert.match(button, /main:\s*\{[^}]*brandBlue/);
});

test("Ripple and Waves title boxes use the named niceGreen token", () => {
  const ripple = readFileSync(path.join(root, "components/ComposeRipple.tsx"), "utf8");
  const waves = readFileSync(path.join(root, "app/(tabs)/waves.tsx"), "utf8");
  assert.match(ripple, /titleFill:\s*\{[\s\S]*backgroundColor:\s*colors\.niceGreen/);
  assert.match(waves, /sectionTitleFill:\s*\{[\s\S]*backgroundColor:\s*colors\.niceGreen/);
  assert.match(waves, /contentStyle=\{\[styles\.sectionPad,\s*styles\.sectionTitleFill\]\}/);
  assert.match(waves, /sectionFrost:\s*\{[\s\S]*alignSelf:\s*"stretch"/);
  assert.match(waves, /sectionFrost:\s*\{[\s\S]*marginHorizontal:\s*ROW_INSET/);
});
