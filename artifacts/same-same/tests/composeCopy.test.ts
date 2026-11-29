import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const composeSrc = readFileSync(path.join(here, "../components/ComposeRipple.tsx"), "utf8");

test("compose heading is What's the topic? and Upload moment stays", () => {
  assert.match(composeSrc, /What&apos;s the topic\?/);
  assert.doesNotMatch(composeSrc, /What&apos;s the moment\?/);
  assert.match(composeSrc, /Upload moment/);
  assert.match(composeSrc, /missing\.push\("a topic"\)/);
  assert.doesNotMatch(composeSrc, /missing\.push\("a moment"\)/);
});

test("Ripple tab mounts shared RippleSentSplash for post-send waiting chrome", () => {
  assert.match(composeSrc, /RippleSentSplash/);
  assert.match(composeSrc, /shouldShowRippleSentWaiting|rippleSentWaiting/);
  const splash = readFileSync(path.join(here, "../components/RippleSentSplash.tsx"), "utf8");
  assert.match(splash, /RippleRings/);
  assert.match(splash, /Send more ripples/);
});

test("Ripple tab uses the same Home lake scene (not deep ocean marks)", () => {
  assert.match(composeSrc, /scene=\{embeddedInTab \? sceneFor\.home/);
  assert.doesNotMatch(composeSrc, /mark=\{embeddedInTab \? "ripple"/);
  assert.doesNotMatch(composeSrc, /mark="ripple"/);
  assert.match(composeSrc, /tone="secondary"/);
  const home = readFileSync(path.join(here, "../app/(tabs)/home.tsx"), "utf8");
  assert.match(home, /scene=\{sceneFor\.home\}/);
});

test("Ripple title is its own left-aligned Pale moss box above Add a photo", () => {
  assert.match(composeSrc, /Send a ripple/);
  assert.match(composeSrc, /SEND_RIPPLE_MARK_SIZE/);
  assert.match(composeSrc, /RippleMark/);
  assert.match(composeSrc, /size=\{SEND_RIPPLE_MARK_SIZE\}/);
  assert.doesNotMatch(composeSrc, /WaveMark/);
  assert.match(composeSrc, /Add a photo/);
  // Distinct title card (Pale moss) above the photo / add-photo card.
  assert.match(composeSrc, /styles\.titleCard/);
  assert.match(composeSrc, /styles\.titleFill/);
  assert.match(composeSrc, /backgroundColor:\s*colors\.surface/);
  assert.match(composeSrc, /justifyContent:\s*"flex-start"/);
  // Title and add-photo are separate Frost cards — heading not inside addPhoto.
  const titleFrost = composeSrc.indexOf("styles.titleCard");
  const photoFrost = composeSrc.indexOf("styles.photoCard");
  const addPhoto = composeSrc.indexOf("styles.addPhoto");
  assert.ok(titleFrost >= 0 && photoFrost > titleFrost, "title card before photo card");
  assert.ok(addPhoto > photoFrost, "add-photo lives in the photo card");
  assert.doesNotMatch(
    composeSrc,
    /Camera or your library — feeling and topic can wait, or come first\./,
  );
  assert.doesNotMatch(composeSrc, /addHint/);
  assert.match(composeSrc, /SEND_RIPPLE_MARK_SIZE = 28/);
  // Size constant used consistently (no mid-HMR stale name).
  assert.doesNotMatch(composeSrc, /SEND_RIPPLE_WAVE_MARK_W/);
});

test("Home capture button wording unchanged in home.tsx", () => {
  const home = readFileSync(path.join(here, "../app/(tabs)/home.tsx"), "utf8");
  assert.match(home, /Capture a moment/);
});

test("Feeling and Topic open in any order — no gating copy", () => {
  assert.doesNotMatch(composeSrc, /feelingReady/);
  assert.doesNotMatch(composeSrc, /Choose a feeling first/);
  assert.doesNotMatch(composeSrc, /topicWaiting/);
  assert.doesNotMatch(composeSrc, /topicFocusToken/);
  // TopicPicker call site — no disabled prop (Button may still use disabled).
  assert.match(
    composeSrc,
    /<TopicPicker\s+value=\{draft\.topic\}\s+onChange=\{onTopicChange\}\s+locked=\{pickerLocked\}\s+scrollRef=\{scrollRef\}/,
  );
});

test("shared TypeAheadPicker collapses to the selected label only", () => {
  const picker = readFileSync(path.join(here, "../components/TypeAheadPicker.tsx"), "utf8");
  assert.match(picker, /Tap to change/);
  assert.doesNotMatch(picker, />\s*Change\s*</);
  assert.match(picker, /Keyboard\.dismiss/);
  assert.doesNotMatch(picker, /Choose a feeling first/);
  // Empty-query browse (Topics) can show a list; Feelings still filter to [].
  assert.match(picker, /matches\.length > 0/);
});

test("upload stays on Ripple confirmation — does not replace to Match or Home", () => {
  const sendStart = composeSrc.indexOf("const send = async");
  const sendBody = composeSrc.slice(sendStart, sendStart + 1400);
  // Splash on Ripple tab; Match is only via "Send more ripples".
  assert.match(sendBody, /router\.replace\("\/ripple"\)/);
  assert.doesNotMatch(sendBody, /pathname:\s*"\/match"/);
  assert.doesNotMatch(sendBody, /replace\("\/home"\)/);
  assert.ok(sendBody.indexOf('router.replace("/ripple")') < sendBody.indexOf("clearDraft"));
  assert.doesNotMatch(sendBody, /motion\.rippleSend/);
  assert.match(sendBody, /setTimeout\(\(\) => clearDraft\(\{\s*keepTodaysTopicFlow:\s*true\s*\}\)/);
  assert.match(composeSrc, /onSendMoreRipples|openMatchForMoreRipples/);
  assert.match(composeSrc, /pathname:\s*"\/match"/); // still used by Send more ripples
});
