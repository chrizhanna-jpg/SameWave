import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const home = readFileSync(path.join(here, "../app/(tabs)/home.tsx"), "utf8");

test("Home keeps the existing tagline and adds bold Catch a Wave line under it", () => {
  assert.match(home, /Someone, somewhere is\{"\\n"\}having a similar moment\./);
  assert.match(home, /Send a Ripple, Catch a Wave/);
  assert.match(home, /fontFamily:\s*font\.bold/);
  const existing = home.indexOf('Someone, somewhere is{"\\n"}having a similar moment.');
  const brand = home.indexOf("Send a Ripple, Catch a Wave");
  assert.ok(existing >= 0 && brand > existing);
});

test("Home brand mark is 30% larger with no SameWave wordmark text", () => {
  assert.match(home, /HOME_BRAND_MARK_SIZE\s*=\s*Math\.round\(156\s*\*\s*1\.3\)/);
  assert.match(home, /<BrandMark\s+size=\{HOME_BRAND_MARK_SIZE\}\s*\/>/);
  assert.doesNotMatch(home, /withName/);
  // BrandMark keeps accessibilityLabel="SameWave" on the glyph itself.
  const brandMark = readFileSync(
    path.join(here, "../components/BrandMark.tsx"),
    "utf8",
  );
  assert.match(brandMark, /accessibilityLabel="SameWave"/);
  // Brand card stays centred; minHeight leaves room without crowding actions.
  assert.match(home, /alignItems:\s*"center"/);
  assert.match(home, /minHeight:\s*248/);
  assert.match(home, /overflow:\s*"visible"/);
});

test("Home pins the two cards above the tab bar (no scroll under the bar)", () => {
  assert.match(home, /useTabBarClearance/);
  // Clearance lives on the pinned footer, not as Screen scroll padding.
  assert.match(home, /styles\.pinned/);
  assert.match(home, /paddingBottom:\s*tabClearance/);
  assert.match(home, /accessibilityLabel="Home cards"/);
  // Screen must not scroll the cards into the tab bar.
  assert.doesNotMatch(home, /\bscroll\s*=\s*\{?true\}?/);
  assert.match(home, /reserveBottom=\{0\}/);
});

test("Home has no standalone Choose from your photos (library lives on Capture)", () => {
  assert.match(home, /label="Capture a moment"/);
  assert.match(home, /label="Capture today's topic"/);
  assert.doesNotMatch(home, /label="Choose from your photos"/);
  assert.doesNotMatch(home, /pickFromLibrary/);
  assert.doesNotMatch(home, /label="Capture this moment"/);
  assert.doesNotMatch(home, /label="Post about today"/);
  assert.doesNotMatch(home, /label="Topical moment"/);
});

test("Home shows today's topic above the soft Capture today's topic CTA", () => {
  assert.match(home, /Today&apos;s topic:/);
  assert.match(home, /\{today\.label\}/);
  assert.match(home, /styles\.todayTopic/);
  // Capture matches BrandMark icon blue; Capture today's topic is lighter softAccent.
  assert.match(home, /styles\.captureMoment/);
  assert.match(home, /colors\.brandBlue/);
  assert.match(home, /tone="white"/);
  assert.match(home, /styles\.todayTopicCta/);
  assert.match(home, /colors\.softAccent/);
  assert.match(home, /label="Capture today's topic"/);
  assert.doesNotMatch(home, /label="Today's topic"/);
  assert.doesNotMatch(home, /label="Topical moment"/);
  // Topic must not be crammed into Button detail (that ellipsizes on one line).
  assert.doesNotMatch(home, /detail=\{today\.label\}/);
  const topicBlock = home.indexOf("styles.todayTopic");
  const cta = home.indexOf('label="Capture today\'s topic"');
  assert.ok(topicBlock >= 0 && cta > topicBlock);
  assert.match(home, /fetchDailyTopicOverride/);
});

test("Home Help and Account clear the status bar with safe-area insets", () => {
  assert.match(home, /useSafeAreaInsets/);
  assert.match(home, /accessibilityLabel="How SameWave works"/);
  assert.match(home, /HomeWelcomePopup/);
  assert.match(home, /AccountAvatar/);
  assert.match(home, /accessibilityLabel="Home toolbar"/);
  assert.match(home, /paddingTop:\s*insets\.top\s*\+\s*space\.sm/);
  assert.match(home, /minHeight:\s*insets\.top\s*\+\s*space\.sm\s*\+\s*layout\.iconButtonSize/);
  // Pinned-cards layout: no legacy layout offset that hid the toolbar.
  assert.doesNotMatch(home, /layout\.homeToolbarOffset/);
  assert.doesNotMatch(home, /from "react-native".*ScrollView|ScrollView[\s\S]*toolbar/);
  assert.doesNotMatch(home, /<\s*ScrollView\b/);
  assert.match(home, /styles\.toolbarHit|minWidth:\s*layout\.iconButtonSize/);
});
