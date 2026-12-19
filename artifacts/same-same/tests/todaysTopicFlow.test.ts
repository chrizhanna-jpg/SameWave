import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");

test("Home Capture today's topic button sets fromTodaysTopic; Capture a moment does not", () => {
  const home = readFileSync(path.join(root, "app/(tabs)/home.tsx"), "utf8");
  assert.match(home, /fromTodaysTopic:\s*locked\s*&&\s*topicId\s*!==\s*null/);
  assert.match(home, /label="Capture today's topic"/);
  assert.match(home, /label="Capture a moment"/);
  assert.doesNotMatch(home, /label="Topical moment"/);
  assert.match(home, /beginCompose\(null,\s*false\)/);
  assert.match(home, /beginCompose\(today\.id,\s*true\)/);
});

test("Today's topic clear pill stays on Ripple compose; top banner removed from main surfaces", () => {
  const heading = readFileSync(path.join(root, "components/TodaysTopicHeading.tsx"), "utf8");
  assert.match(heading, /isTodaysTopicFlow/);
  assert.match(heading, /Today&apos;s topic:/);

  const capture = readFileSync(path.join(root, "app/capture.tsx"), "utf8");
  assert.doesNotMatch(capture, /TodaysTopicHeading/);
  assert.match(capture, /clearDraft\(\)/);

  const compose = readFileSync(path.join(root, "components/ComposeRipple.tsx"), "utf8");
  assert.doesNotMatch(compose, /TodaysTopicHeading/);
  assert.match(compose, /ClearTopicPill/);
  assert.match(compose, /clearDraft\(\{\s*keepTodaysTopicFlow:\s*true\s*\}\)/);

  const match = readFileSync(path.join(root, "app/match.tsx"), "utf8");
  assert.doesNotMatch(match, /TodaysTopicHeading/);
  assert.match(match, /clearDraft\(\)/);

  const splash = readFileSync(path.join(root, "components/RippleSentSplash.tsx"), "utf8");
  assert.doesNotMatch(splash, /TodaysTopicHeading/);
});