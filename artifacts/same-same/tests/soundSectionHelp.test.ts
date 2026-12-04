/**
 * Ripple compose: sound section help (?) + Preview on the chosen-song row.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");

test("Compose sound heading uses SectionHelp — no visible helper paragraph", () => {
  const compose = readFileSync(path.join(root, "components/ComposeRipple.tsx"), "utf8");
  assert.match(compose, /A sound for it/);
  assert.match(compose, /SectionHelpButton/);
  assert.match(compose, /SectionHelpModal/);
  assert.match(compose, /About A sound for it/);
  assert.match(
    compose,
    /Picked from how you're feeling — change it if you like\./,
  );
  // Helper copy lives in the modal only — not a visible subtitle under the heading.
  assert.doesNotMatch(
    compose,
    /<Txt tone="secondary" style=\{styles\.hint\}>\s*Picked from how/,
  );
  assert.doesNotMatch(compose, /styles\.hint/);
});

test("SongPicker Preview sits on the chosen row with Change; names truncate", () => {
  const song = readFileSync(path.join(root, "components/SongPicker.tsx"), "utf8");
  assert.match(song, /Preview/);
  assert.match(song, /Change/);
  assert.match(song, /styles\.chosen/);
  assert.match(song, /numberOfLines=\{1\}/);
  assert.match(song, /ellipsizeMode="tail"/);
  assert.match(song, /Change song/);
  // No separate Preview row below the chosen chip.
  assert.doesNotMatch(song, /chosenWrap/);
  assert.doesNotMatch(song, /alignSelf:\s*"flex-start"/);
});

test("SectionHelp is the shared Waves / Compose help control", () => {
  const help = readFileSync(path.join(root, "components/SectionHelp.tsx"), "utf8");
  assert.match(help, /SectionHelpButton/);
  assert.match(help, /SectionHelpModal/);
  assert.match(help, /name="help"/);
  assert.match(help, /SECTION_HELP_CLOSE = "Close"/);
  const waves = readFileSync(path.join(root, "app/(tabs)/waves.tsx"), "utf8");
  assert.match(waves, /SectionHelpButton/);
  assert.match(waves, /SectionHelpModal/);
});
