import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");

test("Wave ceremony mounts the calm celebration overlay and light haptic", () => {
  const wave = readFileSync(path.join(root, "app/wave/[id].tsx"), "utf8");
  assert.match(wave, /WaveCelebrationOverlay/);
  assert.match(wave, /Haptics\.impactAsync/);
  assert.match(wave, /ImpactFeedbackStyle\.Light/);
  assert.match(wave, /phase === "splash" \|\| phase === "reveal"/);
  assert.match(wave, /WaveSplashWordmark/);
  assert.doesNotMatch(wave, /tintColor=\{colors\.waveHeading\}/);
  assert.doesNotMatch(wave, /splashMarkHalo/);
});

test("Wave pulse plays ordinary wave.mp3, not synthesised swoosh", () => {
  const wave = readFileSync(path.join(root, "app/wave/[id].tsx"), "utf8");
  const sound = readFileSync(path.join(root, "device/sound.ts"), "utf8");
  assert.match(wave, /void playWave\(\)/);
  assert.doesNotMatch(wave, /playWaveSwoosh/);
  assert.match(sound, /assets\/sounds\/wave\.mp3/);
  assert.match(sound, /export async function playWave/);
});

test("Wave splash wordmark uses full-colour glyph and blue/green outline", () => {
  const mark = readFileSync(path.join(root, "components/WaveSplashWordmark.tsx"), "utf8");
  const match = readFileSync(path.join(root, "app/match.tsx"), "utf8");
  assert.match(mark, /<WaveMark width=\{MARK_WIDTH\} \/>/);
  assert.doesNotMatch(mark, /tintColor/);
  assert.match(mark, /colors\.brandBlue/);
  assert.match(mark, /colors\.logoWaveGreen/);
  assert.match(mark, /LinearGradient/);
  // Same glyph asset as Match Offer-a-Wave button.
  assert.match(match, /<WaveMark width=\{44\} \/>/);
  const waveMark = readFileSync(path.join(root, "components/WaveMark.tsx"), "utf8");
  assert.match(waveMark, /samewave-glyph\.png/);
});

test("celebration overlay uses brand blues and respects reduced motion", () => {
  const overlay = readFileSync(path.join(root, "components/WaveCelebrationOverlay.tsx"), "utf8");
  assert.match(overlay, /colors\.softAccent/);
  assert.match(overlay, /colors\.brandBlue/);
  assert.match(overlay, /colors\.waterMid/);
  assert.match(overlay, /if \(!active \|\| reduced\) return null/);
  assert.match(overlay, /PARTICLE_SPECS/);
  assert.match(overlay, /Understated/);
});

test("Wave photo chrome is hidden by default and X + Discover appear together on tap", () => {
  const wave = readFileSync(path.join(root, "app/wave/[id].tsx"), "utf8");
  assert.match(wave, /const \[chrome,\s*setChrome\] = useState\(false\)/);
  assert.match(wave, /const chromeOpacity = useRef\(new Animated\.Value\(0\)\)\.current/);
  assert.match(wave, /if \(!chrome\) showChrome\(\)/);
  assert.match(wave, /else hideChrome\(\)/);
  const headlineBlock = wave.slice(
    wave.indexOf("const headlineAt = setTimeout"),
    wave.indexOf("timers.current = [splashAt, revealAt, headlineAt, musicAt]"),
  );
  assert.doesNotMatch(headlineBlock, /showChrome\(\)/);
  assert.match(wave, /\{chrome \? \(/);
  assert.match(wave, /pointerEvents=\{!details \? "auto" : "none"\}/);
  assert.match(wave, /accessibilityLabel="Close"/);
  assert.match(wave, /accessibilityLabel="Discover"/);
  assert.match(wave, /onPress=\{\(\) => setDetails\(true\)\}/);
  assert.match(wave, /discoverTap/);
});
