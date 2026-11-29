import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const how = readFileSync(path.join(here, "../app/how-it-works.tsx"), "utf8");

const MISSION =
  "SameWave shows you someone on the other side of the world who captured a moment similar to yours. Send them a ripple, and if they agree it's a match, you've made a wave. Send a ripple, catch a wave.";

test("How it works leads with Chris's mission text (verbatim)", () => {
  // JSX may wrap across lines — collapse whitespace for the match.
  const collapsed = how.replace(/\s+/g, " ");
  assert.match(collapsed, new RegExp(MISSION.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  // Existing content stays below.
  assert.match(how, /A match is a ripple, and a match back is a wave\./);
  assert.match(how, /Capture a moment/);
  assert.match(how, /A Wave arrives/);
});
