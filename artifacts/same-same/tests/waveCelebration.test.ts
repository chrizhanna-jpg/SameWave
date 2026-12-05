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
  assert.match(wave, /ImpactFeedbackStyle\[haptic\]|kinshipHapticStyle/);
  assert.match(wave, /phase === "splash" \|\| phase === "reveal"/);
  assert.match(wave, /WaveSplashWordmark/);
  assert.doesNotMatch(wave, /tintColor=\{colors\.waveHeading\}/);
  assert.doesNotMatch(wave, /splashMarkHalo/);
});

test("Wave splash plays the same launch ocean swell as LaunchSplash", () => {
  const wave = readFileSync(path.join(root, "app/wave/[id].tsx"), "utf8");
  const sound = readFileSync(path.join(root, "device/sound.ts"), "utf8");
  const splash = readFileSync(path.join(root, "components/LaunchSplash.tsx"), "utf8");
  // Splash phase (wordmark) — not the pre-photo pulse rings.
  const splashAt = wave.slice(wave.indexOf("const splashAt = setTimeout"));
  assert.match(splashAt, /void playWaveSwoosh\(\)/);
  assert.doesNotMatch(splashAt, /playEffect\(\s*["']chime["']\s*\)/);
  assert.doesNotMatch(wave, /void playWave\(\)/);
  assert.doesNotMatch(wave, /playEffect\(\s*["']chime["']\s*\)/);
  // Pulse rings stay silent so splash is the single branded swell.
  const pulse = wave.slice(
    wave.indexOf("Circles before the photo ceremony"),
    wave.indexOf("const ceremonyReady"),
  );
  assert.doesNotMatch(pulse, /playWaveSwoosh/);
  assert.match(splash, /playWaveSwoosh\(\{\s*fromLaunch:\s*true\s*\}\)/);
  assert.match(sound, /assets\/sounds\/wave-swoosh\.mp3/);
  assert.match(sound, /export async function playWaveSwoosh/);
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

test("splash icon asset is samewave-glyph.png, untinted like Match wave button", () => {
  const waveMark = readFileSync(path.join(root, "components/WaveMark.tsx"), "utf8");
  const wordmark = readFileSync(path.join(root, "components/WaveSplashWordmark.tsx"), "utf8");
  const match = readFileSync(path.join(root, "app/match.tsx"), "utf8");
  const waveScreen = readFileSync(path.join(root, "app/wave/[id].tsx"), "utf8");
  // Single asset path for the logo wave.
  assert.match(waveMark, /require\("\.\.\/assets\/images\/samewave-glyph\.png"\)/);
  // Splash mounts WaveMark with no tintColor (full multi-colour PNG).
  assert.match(wordmark, /<WaveMark width=\{MARK_WIDTH\} \/>/);
  assert.doesNotMatch(wordmark, /tintColor/);
  // Match Offer-a-Wave button — same component, also untinted.
  assert.match(match, /<WaveMark width=\{44\} \/>/);
  assert.doesNotMatch(match.slice(match.indexOf("<WaveMark width={44}"), match.indexOf("<WaveMark width={44}") + 80), /tintColor/);
  // Ceremony no longer passes the old blue silhouette tint.
  assert.doesNotMatch(waveScreen, /tintColor=\{colors\.waveHeading\}/);
  assert.match(waveScreen, /WaveSplashWordmark/);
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

test("Wave kinship celebration lives inside splash wordmark with scaled haptic", () => {
  const wave = readFileSync(path.join(root, "app/wave/[id].tsx"), "utf8");
  assert.match(wave, /WaveKinshipCelebration/);
  assert.match(wave, /waveKinship\(/);
  assert.match(wave, /kinshipHapticStyle/);
  assert.match(wave, /<WaveSplashWordmark>/);
  assert.match(wave, /active=\{phase === "splash"/);
  assert.doesNotMatch(wave, /kinshipDismissed/);
  assert.match(wave, /KINSHIP_SPLASH_HOLD_MS/);
  assert.match(wave, /Animated\.delay\(KINSHIP_SPLASH_HOLD_MS\)/);
  assert.match(wave, /WaveKinshipDetails/);
  assert.match(wave, /kinshipFactsLines/);
  const kinshipUi = readFileSync(path.join(root, "components/WaveKinshipCelebration.tsx"), "utf8");
  assert.match(kinshipUi, /kinshipShowsBurst/);
  assert.match(kinshipUi, /logoWaveGreen/);
  assert.match(kinshipUi, /Easing\.out\(Easing\.back/);
  assert.doesNotMatch(kinshipUi, /playClip|playWaveSwoosh|AsyncStorage/);
  // Celebration is Wave-splash only — never Match / Ripples received offer views.
  const match = readFileSync(path.join(root, "app/match.tsx"), "utf8");
  assert.doesNotMatch(match, /WaveKinshipCelebration|WaveKinshipDetails/);
  const waves = readFileSync(path.join(root, "app/(tabs)/waves.tsx"), "utf8");
  assert.doesNotMatch(waves, /WaveKinshipCelebration/);
  // Sample / demo Make-a-wave taps open Match — never short-circuit to Wave splash.
  assert.match(waves, /Preview sample Ripples must open Match/);
  assert.match(
    waves,
    /if \(!isPreviewOfferId\(offer\.id\)(?:\s*&&\s*!isDemoOfferId\(offer\.id\))?\)/,
  );
});

test("no country names on Wave splash photos; Discover sheet keeps capture labels", () => {
  const wave = readFileSync(path.join(root, "app/wave/[id].tsx"), "utf8");
  assert.match(wave, /<WaveSplashWordmark>/);
  assert.doesNotMatch(wave, /accessibilityLabel="Photo countries"/);
  assert.doesNotMatch(wave, /countriesOpacity/);
  assert.match(wave, /countryLabel=\{sheetCountries\.mine\}/);
  assert.match(wave, /countryLabel=\{sheetCountries\.theirs\}/);
  assert.doesNotMatch(wave, /place \?\? ["']Somewhere["']/);
});

test("Wave photo chrome is hidden by default and X + Discover appear together on tap", () => {
  const wave = readFileSync(path.join(root, "app/wave/[id].tsx"), "utf8");
  assert.match(wave, /const \[chrome,\s*setChrome\] = useState\(shotWaveDiscover\)/);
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
