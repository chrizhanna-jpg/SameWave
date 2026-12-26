/**
 * Fast source guards for must-keep UI — see ../MUST_KEEP_UI.md
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");

function read(rel: string): string {
  return readFileSync(path.join(root, rel), "utf8");
}

test("RULES.md standing policy and shipped-build inventory", () => {
  const rules = readFileSync(path.join(root, "../../RULES.md"), "utf8");
  assert.match(rules, /No feature, fix, or UI element discussed and shipped/);
  assert.match(rules, /merged into `main` before branching new work/);
  assert.match(rules, /mustKeepUi\.test\.ts/);
  assert.match(rules, /Build 73/);
  assert.match(rules, /Build 75/);
  assert.match(rules, /Build 76/);
  assert.match(rules, /Build 77/);
  assert.match(rules, /Build 78/);
  assert.match(rules, /Build 79/);
  assert.match(rules, /Build 80/);
  assert.match(rules, /Build 83/);
  assert.match(rules, /Build 84/);
  assert.match(rules, /Build 85/);
  assert.match(rules, /Build 86/);
  assert.match(rules, /Build 87/);
  assert.match(rules, /Build 88/);
  assert.match(rules, /Build 89/);
  assert.match(rules, /Build 90/);
  assert.match(rules, /Build 91/);
  assert.match(rules, /Build 92/);
  assert.match(rules, /Build 93/);
  assert.match(rules, /Build 94/);
  assert.match(rules, /Build 95/);
  assert.match(rules, /23 Dec 2026/);
  assert.match(rules, /PR #168/);
  assert.match(rules, /Gallery EXIF GPS only/);
  assert.match(rules, /GpsAccessModal/);
  assert.match(rules, /X-SameWave-Direct-Images/);
});

test("AGENTS.md and .cursorrules point agents to RULES.md first", () => {
  const agents = readFileSync(path.join(root, "../../AGENTS.md"), "utf8");
  const cursorrules = readFileSync(path.join(root, "../../.cursorrules"), "utf8");
  assert.match(agents, /RULES\.md/);
  assert.match(agents, /read first/i);
  assert.match(cursorrules, /RULES\.md/);
});

test("MUST_KEEP_UI.md documents all five primary surfaces", () => {
  const doc = read("MUST_KEEP_UI.md");
  for (const heading of [
    "## Home",
    "## Ripple",
    "## Waves",
    "## Matching",
    "## Planet",
    "## Account",
  ]) {
    assert.match(doc, new RegExp(heading));
  }
  assert.match(doc, /mustKeepUi\.test\.ts/);
});

test("Sign-in requires 18+ confirmation before creating an account", () => {
  const signIn = read("app/sign-in.tsx");
  assert.match(signIn, /AGE_CONFIRM_LABEL/);
  assert.match(signIn, /PRIVACY_POLICY_URL/);
  assert.match(signIn, /canCreateAccount\(ageConfirmed\)/);
  assert.match(signIn, /Continue with Google/);
  assert.match(signIn, /Use email instead/);
  assert.match(signIn, /borderColor:\s*"#1F2937"/);
  assert.match(signIn, /backgroundColor:\s*"#FFFFFF"/);
  assert.match(signIn, /backgroundColor:\s*"#28A0F8"/);
  assert.match(read("core/ageConfirm.ts"), /samewave-18-plus-signup/);
  assert.match(read("core/ageConfirm.ts"), /I confirm I am 18 or older/);
  assert.match(read("core/ageConfirm.ts"), /https:\/\/samewave\.onrender\.com\/privacy/);
  assert.match(read("MUST_KEEP_UI.md"), /I confirm I am 18 or older/);
  assert.match(read("MUST_KEEP_UI.md"), /#1F2937/);
  const rules = readFileSync(path.join(root, "../../RULES.md"), "utf8");
  assert.match(rules, /Adults only \(18\+\)/);
  assert.match(rules, /23 Dec 2026/);
  assert.match(rules, /samewave-18-plus-signup/);
});

test("Home keeps capture actions and welcome chrome", () => {
  const home = read("app/(tabs)/home.tsx");
  assert.match(home, /label="Capture a moment"/);
  assert.match(home, /label="Capture today's topic"/);
  assert.match(home, /HomeIdeaChips/);
  assert.match(home, /HomeWelcomePopup/);
  assert.match(home, /warmLocation\(\)/);
  assert.match(home, /sceneSpacer/);
  assert.match(home, /mainColumn/);
  assert.match(home, /GpsAccessModal/);
});

test("Ripple: no top topic banner; ClearTopicPill; GPS modal on upload/library", () => {
  const compose = read("components/ComposeRipple.tsx");
  assert.doesNotMatch(compose, /TodaysTopicHeading/);
  assert.match(compose, /Send a ripple/);
  assert.match(compose, /ClearTopicPill/);
  assert.match(compose, /GpsAccessModal/);
  assert.match(compose, /openGpsModal\("upload"\)/);
  assert.match(compose, /resolveLibraryGpsPickModalKind/);
  assert.match(compose, /LibraryPhotoNoGpsModal/);
});

test("Build 78: Delicious and Laughing feelings with server whitelist", () => {
  const emotions = readFileSync(path.join(here, "../data/emotions.ts"), "utf8");
  const allowed = readFileSync(
    path.join(here, "../../api-server/src/lib/allowedEmotions.ts"),
    "utf8",
  );
  assert.match(emotions, /id: "delicious"/);
  assert.match(emotions, /label: "Delicious"/);
  assert.match(emotions, /id: "laughing"/);
  assert.match(emotions, /label: "Laughing"/);
  assert.match(allowed, /"delicious"/);
  assert.match(allowed, /"laughing"/);
  assert.match(allowed, /"funny"/);
});

test("Build 79: front-and-center GPS modal; S25 Home toolbar clearance", () => {
  const capture = readFileSync(path.join(here, "../app/capture.tsx"), "utf8");
  const marker = readFileSync(path.join(here, "../core/libraryGpsUx.ts"), "utf8");
  assert.match(marker, /BUILD_79_SHIP_MARKER/);
  assert.match(capture, /GpsAccessModal/);
  assert.match(capture, /BUILD_79_SHIP_MARKER/);
  assert.match(capture, /problemBelow/);
});

test("Waves empty making-waves copy sets expectations for incoming Ripples", () => {
  const waves = read("app/(tabs)/waves.tsx");
  assert.match(waves, /Currently no Ripples received\. Ripples may arrive in a few days\./);
  assert.match(waves, /When someone matches their moment to one of yours, it lands here\./);
  assert.doesNotMatch(waves, /Nothing to make a wave yet/i);
});

test("Matching keeps offer flow without top topic banner or post-upload overlay", () => {
  const match = read("app/match.tsx");
  assert.doesNotMatch(match, /TodaysTopicHeading/);
  assert.doesNotMatch(match, /POST_UPLOAD_MATCH_CUE/);
  assert.doesNotMatch(match, /Your Ripple is out — now pick a photo to match with/);
  assert.match(match, /RippleMark/);
});

test("Build 81: self-accept Wave does not badge; ship marker", () => {
  const badge = read("core/wavesTabBadge.ts");
  assert.match(badge, /BUILD_81_SHIP_MARKER/);
  assert.match(badge, /samewave-build-81-no-self-wave-badge/);
  const wavesCore = read("core/waves.ts");
  assert.match(wavesCore, /waveEligibleForUnreadNotification/);
  const app = read("state/AppState.tsx");
  assert.match(app, /markSelfAcceptedWaveQuiet/);
  const wavesTab = read("app/(tabs)/waves.tsx");
  assert.match(wavesTab, /BUILD_81_SHIP_MARKER/);
});

test("Build 82: clean inbox accept → Wave ceremony; ship marker", () => {
  const flow = read("core/inboxAcceptFlow.ts");
  assert.match(flow, /BUILD_82_SHIP_MARKER/);
  assert.match(flow, /samewave-build-82-clean-wave-accept-flow/);
  assert.match(read("app/match.tsx"), /beginInboxAcceptFlight/);
  assert.match(read("app/wave/[id].tsx"), /findWaveForInboxRoute/);
  assert.match(read("app/(tabs)/waves.tsx"), /BUILD_82_SHIP_MARKER/);
});

test("Build 83: Planet tab focus loop fix; ship marker", () => {
  const focus = read("core/planetTabFocus.ts");
  assert.match(focus, /BUILD_83_SHIP_MARKER/);
  assert.match(focus, /samewave-build-83-planet-tab-focus-loop-fix/);
  const mapTab = read("app/(tabs)/map.tsx");
  assert.match(mapTab, /BUILD_83_SHIP_MARKER/);
  assert.match(mapTab, /Intentionally omit waves \/ wavesKnown \/ sync/);
  assert.match(read("core/planetCountriesReached.ts"), /PLANET_COUNTRY_BOTH_ENDS_MARKER/);
  const help = read("core/homeHelpCopy.ts");
  assert.match(help, /HOME_HELP_COPY_MARKER/);
  assert.match(help, /No names, no profiles, just a shared moment/);
  assert.match(read("app/(tabs)/home.tsx"), /HomeHelpPopup/);
  assert.match(read("components/HomeWelcomePopup.tsx"), /Welcome to SameWave/);
  assert.doesNotMatch(read("components/HomeWelcomePopup.tsx"), /HOME_HELP_INTRO_COPY/);
});

test("Build 80: no-EXIF gallery modal, markers, library EXIF policy", () => {
  const marker = read("core/libraryGpsUx.ts");
  assert.match(marker, /BUILD_80_SHIP_MARKER/);
  assert.match(marker, /LIBRARY_PHOTO_GPS_POLICY_MARKER/);
  assert.match(read("core/libraryPhotoGpsPolicy.ts"), /samewave-library-exif-gps-only/);
  const capture = read("app/capture.tsx");
  assert.match(capture, /BUILD_80_SHIP_MARKER/);
  assert.match(capture, /LibraryPhotoNoGpsModal/);
});

test("Build 84 Match blur-clear button gate was superseded by Chris on 21 Dec 2026", () => {
  const rules = readFileSync(path.join(root, "../../RULES.md"), "utf8");
  assert.match(rules, /21 Dec 2026/);
  assert.match(rules, /Builds 67–83/);
  assert.match(read("app.json"), /"version": "1.3.56"/);
  assert.match(read("app.json"), /"versionCode": 95/);
});

test("Build 87 Ripple fields scroll above the keyboard on focus before typing", () => {
  assert.match(read("core/typeAheadFit.ts"), /samewave-build-87-keyboard-focus-scroll/);
  assert.match(read("components/ComposeRipple.tsx"), /BUILD_87_KEYBOARD_FOCUS_SCROLL_MARKER/);
  assert.match(read("components/TypeAheadPicker.tsx"), /active:\s*focused\s*\|\|\s*searching/);
  assert.match(read("components/TopicPicker.tsx"), /active:\s*focused\s*\|\|\s*searching/);
  assert.match(read("MUST_KEEP_UI.md"), /Keyboard focus-scroll \(Build 87\)/);
  const rules = readFileSync(path.join(root, "../../RULES.md"), "utf8");
  assert.match(rules, /samewave-build-87-keyboard-focus-scroll/);
});

test("Build 87 Match buttons use restored Builds 67–83 snappy timing", () => {
  const actions = read("core/matchPassActions.ts");
  assert.match(actions, /BUILD_87_MATCH_BUTTONS_SNAPPY_MARKER/);
  assert.match(actions, /samewave-build-87-match-buttons-snappy/);
  const match = read("app/match.tsx");
  assert.match(match, /BUILD_87_MATCH_BUTTONS_SNAPPY_MARKER/);
  assert.match(match, /useState\(true\)/);
  assert.doesNotMatch(match, /onBottomPhotoBlurClear/);
  assert.match(read("MUST_KEEP_UI.md"), /Builds 67–83/);
  const rules = readFileSync(path.join(root, "../../RULES.md"), "utf8");
  assert.match(rules, /samewave-build-87-match-buttons-snappy/);
  assert.match(rules, /21 Dec 2026/);
});

test("Build 88 Skip does not reload the Match deck and the first batch stays small", () => {
  const match = read("app/match.tsx");
  assert.match(match, /BUILD_88_NO_SKIP_RELOAD_MARKER/);
  assert.match(match, /samewave-build-88-no-skip-reload-fast-first-batch/);
  assert.match(match, /MATCH_FIRST_BATCH_LIMIT/);
  assert.match(read("core/matchDeckLoad.ts"), /MATCH_FIRST_BATCH_LIMIT = 8/);
  assert.match(read("MUST_KEEP_UI.md"), /Build 88/);
  const rules = readFileSync(path.join(root, "../../RULES.md"), "utf8");
  assert.match(rules, /samewave-build-88-no-skip-reload-fast-first-batch/);
});

test("Build 89 Skip does not flash black or ghost the previous photo", () => {
  const match = read("app/match.tsx");
  assert.match(match, /BUILD_89_NO_SKIP_FLASH_MARKER/);
  assert.match(match, /samewave-build-89-no-skip-flash/);
  assert.match(read("components/WaveJoin.tsx"), /BOTTOM_OUTGOING_LAYER_KEY/);
  assert.match(read("components/WaveJoin.tsx"), /BOTTOM_CURRENT_LAYER_KEY/);
  assert.match(read("MUST_KEEP_UI.md"), /Build 89/);
  const rules = readFileSync(path.join(root, "../../RULES.md"), "utf8");
  assert.match(rules, /samewave-build-89-no-skip-flash/);
  assert.match(read("app.json"), /"version": "1.3.56"/);
  assert.match(read("app.json"), /"versionCode": 95/);
});

test("Build 90 a sent Ripple confirms then returns to Matching", () => {
  const match = read("app/match.tsx");
  assert.match(match, /BUILD_90_RIPPLE_AUTO_RETURN_MARKER/);
  assert.match(match, /samewave-build-90-ripple-auto-return/);
  assert.match(match, /RIPPLE_SENT_CONFIRM_MS/);
  assert.match(match, /showRippleSentConfirm/);
  assert.match(read("core/rippleAutoReturn.ts"), /RIPPLE_SENT_CONFIRM_MS = 2500/);
  assert.match(read("components/RippleSentSplash.tsx"), /Your Ripple is out there/);
  assert.match(read("components/RippleSentSplash.tsx"), /RIPPLE_SENT_HOME_LABEL/);
  assert.match(read("MUST_KEEP_UI.md"), /Build 90/);
  const rules = readFileSync(path.join(root, "../../RULES.md"), "utf8");
  assert.match(rules, /samewave-build-90-ripple-auto-return/);
  assert.match(rules, /22 Dec 2026/);
  assert.match(read("app.json"), /"version": "1.3.56"/);
  assert.match(read("app.json"), /"versionCode": 95/);
});

test("Build 91 Match tap-the-photo Report this photo", () => {
  const match = read("app/match.tsx");
  const wave = read("app/wave/[id].tsx");
  assert.match(match, /MATCH_REPORT_PHOTO_MARKER/);
  assert.match(match, /samewave-match-hidden-report-photo/);
  assert.match(match, /BUILD_91_MATCH_TAP_REPORT_MARKER/);
  assert.match(match, /samewave-build-91-match-tap-report/);
  assert.doesNotMatch(match, /accessibilityLabel="Discover"/);
  assert.match(match, /onCandidatePhotoPress/);
  assert.match(match, /MATCH_REPORT_LABEL/);
  assert.match(match, /backend\.reportPhoto\(/);
  assert.match(wave, /Report this photo/);
  assert.match(read("MUST_KEEP_UI.md"), /Build 91 tap-the-photo Report/);
  assert.match(read("MUST_KEEP_UI.md"), /no Discover button/);
  const rules = readFileSync(path.join(root, "../../RULES.md"), "utf8");
  assert.match(rules, /samewave-match-hidden-report-photo/);
  assert.match(rules, /samewave-build-91-match-tap-report/);
  assert.match(rules, /22 Dec 2026/);
  assert.match(rules, /no Discover button/);
  assert.match(read("app.json"), /"version": "1.3.56"/);
  assert.match(read("app.json"), /"versionCode": 95/);
});

test("Build 94 18+ tickbox uses high-contrast unchecked and checked styles", () => {
  const signIn = read("app/sign-in.tsx");
  assert.match(signIn, /borderColor:\s*"#1F2937"/);
  assert.match(signIn, /backgroundColor:\s*"#FFFFFF"/);
  assert.match(signIn, /borderWidth:\s*2/);
  assert.match(signIn, /backgroundColor:\s*"#28A0F8"/);
  assert.match(signIn, /ageCheck:\s*\{\s*color:\s*"#FFFFFF"\s*\}/);
  assert.match(read("MUST_KEEP_UI.md"), /18\+ tickbox contrast \(Chris, 24 Dec 2026, Build 94\)/);
  const rules = readFileSync(path.join(root, "../../RULES.md"), "utf8");
  assert.match(rules, /Build 94 \(1\.3\.55\)/);
  assert.match(rules, /#1F2937/);
  assert.match(rules, /#28A0F8/);
  assert.match(read("app.json"), /"version": "1.3.56"/);
  assert.match(read("app.json"), /"versionCode": 95/);
});

test("Build 93 Planet All Waves hydrates from cache and prefetches at boot", () => {
  assert.match(read("core/planetAllWavesCache.ts"), /samewave-build-93-planet-all-waves-cache/);
  assert.match(read("state/AppState.tsx"), /refreshPlanetWaves/);
  assert.match(read("state/AppState.tsx"), /PLANET_WAVES_STORAGE_NAME/);
  assert.match(read("app/(tabs)/map.tsx"), /selectPlanetAllWaves/);
  assert.match(read("MUST_KEEP_UI.md"), /All Waves cache \(Build 93\)/);
  const rules = readFileSync(path.join(root, "../../RULES.md"), "utf8");
  assert.match(rules, /samewave-build-93-planet-all-waves-cache/);
  assert.match(rules, /PR #171/);
  assert.match(rules, /PR #172/);
  assert.match(read("app.json"), /"version": "1.3.56"/);
  assert.match(read("app.json"), /"versionCode": 95/);
});

test("Build 92 Feeling and Topic dropdowns show multiple suggestions above the keyboard", () => {
  assert.match(read("core/typeAheadFit.ts"), /samewave-build-92-dropdown-suggestions/);
  assert.match(read("components/ComposeRipple.tsx"), /BUILD_92_DROPDOWN_SUGGESTIONS_MARKER/);
  assert.match(read("components/ComposeRipple.tsx"), /typeAheadKeyboardOpenScrollPad/);
  assert.match(read("hooks/useTypeAheadFit.ts"), /typeAheadReservedExtraBelow/);
  assert.match(read("MUST_KEEP_UI.md"), /Dropdown clearance \(Build 92\)/);
  const rules = readFileSync(path.join(root, "../../RULES.md"), "utf8");
  assert.match(rules, /samewave-build-92-dropdown-suggestions/);
  assert.match(rules, /dropdownKeyboardClearance\.test\.ts/);
  assert.match(read("app.json"), /"version": "1.3.56"/);
  assert.match(read("app.json"), /"versionCode": 95/);
});

test("Build 95 security patch keeps version 1.3.56 / 95 and auth markers", () => {
  assert.match(read("app.json"), /"version": "1.3.56"/);
  assert.match(read("app.json"), /"versionCode": 95/);
  assert.match(read("backend/http.ts"), /samewave-build-95-clerk-token-refresh/);
  assert.match(read("backend/http.ts"), /samewave-build-95-auth-headers/);
  assert.match(read("state/AppState.tsx"), /BUILD_95_CLERK_TOKEN_REFRESH_MARKER/);
  assert.match(read("state/AppState.tsx"), /getToken\(\{ fresh: true \}\)/);
  assert.match(read("core/rippleRemovedNotice.ts"), /Authorization/);
  const rules = readFileSync(path.join(root, "../../RULES.md"), "utf8");
  assert.match(rules, /Build 95 \(1\.3\.56\)/);
  assert.match(rules, /express-rate-limit/);
  assert.match(rules, /magic-byte/);
});

test("Build 85 Feeling and Topic autocomplete keep prefix matches and recover on backspace", () => {
  const rules = readFileSync(path.join(root, "../../RULES.md"), "utf8");
  assert.match(rules, /Feeling and Topic autocomplete/);
  assert.match(rules, /autocompleteFilterReset\.test\.ts/);
  assert.match(read("MUST_KEEP_UI.md"), /Feeling and Topic autocomplete \(Build 85\)/);
  assert.match(read("core/typeAheadFit.ts"), /samewave-build-85-autocomplete-fix/);
  assert.match(read("components/ComposeRipple.tsx"), /BUILD_85_AUTOCOMPLETE_MARKER/);
  assert.match(read("tests/autocompleteFilterReset.test.ts"), /wond/);
});

test("Build 84 Wave pair Share discovery uses vibrant Wave blue accent", () => {
  const chrome = read("core/wavePairShareChrome.ts");
  assert.match(chrome, /BUILD_84_WAVE_PAIR_SHARE_MARKER/);
  assert.match(chrome, /samewave-build-84-wave-pair-share-accent/);
  assert.match(chrome, /WAVE_PAIR_SHARE_ACCENT_FILL/);
  const wave = read("app/wave/[id].tsx");
  assert.match(wave, /WAVE_PAIR_SHARE_ACCENT_FILL/);
  assert.match(wave, /WAVE_PAIR_SHARE_ON_ACCENT/);
  assert.match(wave, /kind="main"/);
  assert.match(wave, /name="share"/);
  assert.match(read("MUST_KEEP_UI.md"), /Share discovery \(Build 84\)/);
});

test("Build 77 Match actions show Skip / Ripple / Wave labels with capped scaling", () => {
  const match = read("app/match.tsx");
  assert.match(match, /MATCH_PASS_LABEL\s*=\s*"Skip"/);
  assert.match(match, /MATCH_RIPPLE_LABEL\s*=\s*"Ripple"/);
  assert.match(match, /MATCH_WAVE_LABEL\s*=\s*"Wave"/);
  assert.match(match, /maxFontSizeMultiplier=\{1\.15\}/);
  assert.match(match, /numberOfLines=\{1\}/);
  assert.match(match, /MATCH_WAVE_LABEL : MATCH_RIPPLE_LABEL/);
});

test("Build 73 matching: direct images, prefetch, no black bottom placeholder", () => {
  const http = read("backend/http.ts");
  const match = read("app/match.tsx");
  assert.match(http, /DIRECT_IMAGES_CAPABILITY_HEADER/);
  assert.match(http, /X-SameWave-Direct-Images/);
  assert.match(match, /prefetchMatchDeckLead/);
  assert.match(match, /prefetchMatchCandidateImages/);
  assert.match(match, /matchAwaitingDeckBottomSide/);
  assert.match(match, /shouldPaintMatchBottomPlaceholder/);
  assert.match(match, /bottomOutgoing/);
  assert.match(match, /blurPreview: true/);
});

test("Planet: scope toggle; teal vs gold; no draw-in for others", () => {
  const mapTab = read("app/(tabs)/map.tsx");
  const worldMap = read("components/WorldMap.tsx");
  const waveDetail = read("app/wave/[id].tsx");
  assert.match(mapTab, /label="My waves"/);
  assert.match(mapTab, /label="All waves"/);
  assert.match(mapTab, /replacePlanetWaveCatalog/);
  assert.match(waveDetail, /getMutualWave/);
  assert.match(waveDetail, /viewerInWave/);
  assert.match(worldMap, /waveMineLine/);
  assert.match(worldMap, /waveOtherLine/);
  assert.match(
    worldMap,
    /draw=\{[\s\S]*line\.ownedByMe[\s\S]*drawingIds\.includes\(line\.waveId\)/,
  );
});

test("Account: signed-in email and styled Open settings for location", () => {
  const account = read("app/account.tsx");
  assert.match(account, /useUser/);
  assert.match(account, /Signed in as/);
  assert.match(account, /OpenSettingsButton/);
  assert.match(account, /PHOTO_LOCATION_FIX_LABEL/);
});

test("Ripple-sent splash and capture omit top TodaysTopicHeading", () => {
  assert.doesNotMatch(read("components/RippleSentSplash.tsx"), /TodaysTopicHeading/);
  assert.doesNotMatch(read("app/capture.tsx"), /TodaysTopicHeading/);
});

test("Build 76 capture is snap-first with warm GPS and blank-shot guard", () => {
  const capture = read("app/capture.tsx");
  assert.match(capture, /peekWarmCoords\(\)/);
  assert.match(capture, /captureShotUri/);
  assert.match(capture, /shouldRetryBlankCapture/);
  assert.match(capture, /CAMERA_READY_NEVER_FIRES_FALLBACK_MS/);
  assert.match(capture, /warmLocation/);
  assert.doesNotMatch(capture, /resolveCountryForCameraCapture/);
  assert.doesNotMatch(capture, /GETTING_LOCATION_MESSAGE/);
});

test("Build 76 Android Frost cards use BlurView translucency", () => {
  const frost = read("components/Frost.tsx");
  assert.doesNotMatch(frost, /solidCardOnAndroid/);
  assert.match(frost, /blurMethod: "dimezisBlurView"/);
});

test("Build 76 Home welcome respects Don't show again toggle", () => {
  const home = read("app/(tabs)/home.tsx");
  const popup = read("components/HomeWelcomePopup.tsx");
  assert.match(home, /welcomePausedWhileOnHomeRef/);
  assert.match(home, /tryOpenHomeWelcome/);
  assert.match(popup, /if \(dontShow\)/);
  assert.match(popup, /setHomeWelcomeHidden\(true\)/);
});