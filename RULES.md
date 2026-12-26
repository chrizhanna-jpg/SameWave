# SameWave standing rules (Chris & Marina)

**Read this file before any product, UI, or mobile change.** Coding agents must also follow `AGENTS.md`, `artifacts/same-same/MUST_KEEP_UI.md`, and `artifacts/same-same/tests/mustKeepUi.test.ts`.

## Standing rules

1. **No silent regressions.** No feature, fix, or UI element discussed and shipped between Chris and Marina may be dropped or regressed without an **explicit decision recorded in the same pull request** (why it is removed or changed, and who approved it).

2. **Main must track the latest shipped build.** Every shipped Android `versionCode` / Play closed-test build branch must be **merged into `main` before branching new work**, so `main` never lags behind the app build users are testing. (Build 74 regressed because builds 63–73 lived only on `cursor/camera-gps-warmup` while `main` stayed at build 62/74 without that merge.)

3. **Gallery EXIF GPS only — never live phone GPS for library uploads.** Choosing a photo from the device gallery or library **must** use GPS coordinates **embedded in the file** (EXIF / MediaLibrary metadata). **Never** substitute the phone’s **live** GPS at pick time, on Ripple compose, or at upload for a library photo. Live device GPS is allowed for **in-app camera** capture (`peekWarmCoords`, `coordsHere` / `countryHere` on the camera path) and for **Planet** globe / region context — not for gallery picks. Full spec: [`docs/PHOTO_LOCATION_POLICY.md`](docs/PHOTO_LOCATION_POLICY.md). Guarded by `artifacts/same-same/tests/libraryPhotoGpsPolicy.test.ts` and `libraryPhotoGpsPolicy.ts`.

4. **Change the guardrails with the product.** Any pull request that **alters or removes** an item in the [Shipped improvements](#shipped-improvements-builds-63–77) list must **in the same PR**:
   - update this `RULES.md` entry (and approval note if removing), and
   - update `artifacts/same-same/MUST_KEEP_UI.md` when the change is UI-facing, and
   - update `artifacts/same-same/tests/mustKeepUi.test.ts` (or other regression tests named here) so CI catches future drops.

5. **Keyboard must not cover focused inputs.** Focusing a text field (Feeling, Topic, song search, sign-in, country search) must keep that field above the keyboard as soon as the keyboard opens — before the first typed character. Feeling and Topic suggestion dropdowns must also keep **4–5 rows** visible above the keyboard (not clipped to a single row). Guarded by `artifacts/same-same/tests/keyboardFocusScroll.test.ts`, `artifacts/same-same/tests/keyboardAvoidanceGuard.test.ts`, and `artifacts/same-same/tests/dropdownKeyboardClearance.test.ts`.

6. **Adults only (18+).** Chris approved 23 Dec 2026. SameWave is strictly for users aged 18 and over. Creating an account requires the confirmation **I confirm I am 18 or older** and a link to the Privacy Policy at `https://samewave.onrender.com/privacy`. Returning sign-in for an existing email account stays available. Guarded by `artifacts/same-same/tests/ageConfirmSignUp.test.ts` (`samewave-18-plus-signup`) and `artifacts/api-server/src/routes/legalPrivacy.test.ts`.

Detail for mobile UI lives in `artifacts/same-same/MUST_KEEP_UI.md`. Run `pnpm test` in `artifacts/same-same` after edits (includes `tests/mustKeepUi.test.ts`).

---

## Shipped improvements (Builds 63–79)

Each line is a committed, user-visible or stability fix tied to Play / Expo closed testing. Build numbers match Android `versionCode` in `artifacts/same-same/app.json` at ship time unless noted. Inventory covers **Builds 63–95**.

### Build 63
- **Inbox wave pairs oriented for the viewer** (your photo on top in Making Waves preview rows).
- **Android versionCode 63** / continued 1.3.x train off build 62 baseline.

### Build 64
- **Post-sign-in waiting screen** until bootstrap finishes (no empty gate shell).
- **Camera / capture location prompts** and related gate UX hardening.
- **Android versionCode 64**.

### Build 65
- **Android in-app camera guard** against near-black first captures.
- **Android versionCode 65**.

### Build 66
- **Match: reduce black gaps** via inline previews and calmer candidate resolve timing.
- **Match image prefetch** uses authenticated sources correctly (no blank/auth-stall regressions).
- **Account: signed-in primary email** shown on Account (Clerk `useUser` / primary email).

### Build 67
- **Match: no-black first open and end-of-deck** transitions; **1s parallel blur-to-clear** on candidate photos.
- **Match: faster Pass chrome** (halved pass-action hide; warm deck-lead previews).
- **Android versionCode 67** / 1.3.28.

### Build 68
- **Match: Pass/Ripple actions reveal ~500ms after tap**, not only after photo sharpen (superseded for button timing by Build 84 blur-clear gate — see below).
- **Android versionCode 68** / 1.3.29.

### Build 69
- **Past moments: fix cross-account GET cache replay** (no wrong account history).
- **Android versionCode 69** / 1.3.30.

### Build 70
- **Upload: fix break when `getAccountId` is synchronous** (ripple upload reliability).
- **Daily topic: retry fetch up to 60s** for Render API cold starts.

### Build 71
- **Match: prefetch public HD** for more lead deck cards (smoother Pass).
- **Android versionCode 71** / 1.3.32.

### Build 72
- **Match + API: `X-SameWave-Direct-Images`** (`DIRECT_IMAGES_CAPABILITY_HEADER`) so candidates keep **public R2 display URLs** (no per-card auth image stalls).
- **Feelings: Funny preset** on client and server allowlist (with alias cleanup from Fun).

### Build 73 (`cursor/camera-gps-warmup` @ `3af5367`, 1.3.34)
- **Match: no black frames between candidates** — `shouldPaintMatchBottomPlaceholder`, `matchAwaitingDeckBottomSide`, `bottomOutgoing` + `blurPreview` deck-preview with `onSoftReady` morph; Pass slot helpers.
- **Match: `prefetchMatchDeckLead` / `prefetchMatchCandidateImages`** for upcoming bottom photos.
- **Capture: warm GPS before shutter** (`resolveCountryForCameraCapture`, getting-location status) — not snap-first-only on capture.
- **Launch / auth gates:** Clerk token before boot country fetch, sign-in gate fixes, post-sign-in bootstrap, stable **Expo Go EAS channel** docs (`exposdk:58.0.0`).
- **Planet / country:** home tabs without blocking country gate; Planet country warmup prompt.
- **Inbox / waves:** viewer-oriented pairs; Making Waves stack order fixes.
- **Disable automatic background reach votes** in the app.

### Build 74 (`main`, PR #151 — must include merged 63–73 content after PR #152)
- **Home:** welcome popup, frost/layout polish, idea chips, warm GPS on focus, capture actions.
- **Planet:** **My waves / All waves**, global wave listing, **gold (mine) vs teal (others)** map strokes.
- **`ClearTopicPill`** on Ripple for locked today’s topic (bottom chip).
- **Android versionCode 74** / 1.3.35 on `main` — **incomplete without merge of build 73 mobile fixes** (see standing rule 2).

### Build 75 (PR #152, Expo preview only until verified)
- **Restore merge of builds 63–73 + PR #151** on one branch (matching black-screen stack, direct images header, account email, camera GPS warmup, etc.).
- **Account:** **Signed in as &lt;email&gt;** above version; **Open settings** as a clear button with icon for photo location when GPS access is blocked.
- **Ripple / capture / match / splash:** **no top `TodaysTopicHeading`**; **ClearTopicPill** only on Ripple tab when topic locked.
- **Location warnings:** red GPS copy + Open settings **only when** `photoLocationPermissionBlocksGps` (not while warming).
- **Planet:** **teal (other users’) lines render instantly** — draw-in animation **only for owned gold lines**.
- **Waves empty state:** **Currently no Ripples received. Ripples may arrive in a few days.** with helper **When someone matches their moment to one of yours, it lands here.**
- **`MUST_KEEP_UI.md`**, this **`RULES.md`**, and **`tests/mustKeepUi.test.ts`** guard the above and build 73 matching/capture/account fixes.

### Build 76 (Build 75 phone-test follow-ups)
- **Android Frost `kind="card"`:** `BlurView` with `blurMethod: "dimezisBlurView"` and translucent palette fill — **no** `solidCardOnAndroid` opaque override.
- **Home welcome popup:** With **Don't show again** off, **Got it** only dismisses for now; popup returns on **Home tab focus** or **app resume** until the switch is on and **Got it** persists hide. Dismiss does not instantly re-open while still on Home.
- **Home toolbar clearance:** Top **?** and Account controls sit fully above the brand frost card (S25-class Android — no corner overlap).
- **Capture shutter:** **Snap-first** — photo on tap without blocking on GPS; attach `peekWarmCoords()` when warm; region resolves on Ripple upload (`ComposeRipple`). Keep blank-capture retry, `CAMERA_READY_NEVER_FIRES_FALLBACK_MS`, `warmLocation()`, and strict library EXIF GPS.
- **Planet All waves:** tapping another user's Wave (cluster or line) opens **Wave detail**; **Undo Wave** only when the signed-in user is in the pair (`GET /echoes/mutual/:echoId` + planet catalog).

### Build 77 (1.3.38)
- **Match action labels:** under the existing Pass / Ripple / Wave icon discs — **`Skip`**, **`Ripple`**, and **`Wave`** respectively (small single-line caption, `maxFontSizeMultiplier` capped); same `SoftIconDisc` touch targets.
- **Android versionCode 77** / 1.3.38 (includes PR #156 Planet All waves tap fix).

### Build 78 (1.3.39)
- **GPS permission UX:** every gallery / library path that requires embedded photo GPS shows a short message plus **Open Settings** or **Turn on location** (`LibraryGpsProblem`); capture viewfinder keeps the banner **below** the preview (no overlap). Strict library EXIF GPS — never live phone location for gallery picks.
- **Home toolbar clearance:** top **?** and Account controls stay above the brand frost card on S25-class Android (`sceneSpacer` / `mainColumn`).
- **Feelings:** **Delicious** (`delicious`, joy music) and **Laughing** (`laughing`, joy music) with full type-ahead food/comedy aliases; legacy **Funny** (`funny`) unchanged for stored ripples.
- **Android versionCode 78** / 1.3.39.

### Build 79 (1.3.40)
- **GPS access modal:** Ripple, Camera, and Home gallery / upload paths use one shared **front-and-center** `GpsAccessModal` (never scroll-bottom dead ends) with **Allow GPS permission**, **Turn on phone GPS**, and **Open app permissions** as appropriate; auto-dismiss when device GPS and foreground permission are on after returning from Settings. Strict library EXIF GPS unchanged.
- **Android versionCode 79** / 1.3.40.

### Build 80 (1.3.41)
- **Gallery photos without EXIF GPS:** when permissions and phone GPS are already fine but the picked file has no embedded coordinates, show dedicated **`LibraryPhotoNoGpsModal`** (Choose another photo / Take a photo instead / Close) instead of `GpsAccessModal`. **`GpsAccessModal` unchanged** for GPS-off or permission-missing cases (Ripple, Camera, Home, upload gate). No live phone-GPS fallback for gallery.
- **Match:** remove top overlay **`Your Ripple is out — now pick a photo to match with`** — **Chris explicitly requested removal, 20 Dec 2026** (close button and rest of Match UI unchanged).
- **Android versionCode 80** / 1.3.41.

### Build 81 (1.3.42)
- **Waves badge:** mutual Waves you form by accepting a received Ripple on this phone **do not** increment the Waves tab badge or show the new-Wave mark (`startedByMe === false` from `/echoes/mine`, plus persisted seen tokens on self-accept). **Remote** completions (other phone accepted your Ripple, `startedByMe === true`) keep badge + new-Wave behavior.
- **Android versionCode 81** / 1.3.42.

### Build 82 (1.3.43)
- **Make a wave accept flow:** tapping **Wave** on a received Ripple goes straight into the Wave ceremony and completed Wave detail — **no** flash of the Waves tab while `/echoes/mine` syncs, and **no** return of Match **Skip / Wave** chrome after the celebration (inbox accept flight + route-aware Wave resolve across echo id remap).
- **Android versionCode 82** / 1.3.43.

### Build 83 (1.3.44)
- **Planet tab:** stop `useFocusEffect` refresh loop — omit `waves`, `wavesKnown`, and `sync` from focus deps (same pattern as Waves tab) so `syncNow` churn no longer cancels in-flight `listPlanetWaves()` responses or hammers `GET /api/echoes/planet-waves` ~2×/sec while Planet stays focused.
- **Planet country count:** footer “countries reached” counts **both** `mine` and `theirs` endpoints (same set as `WorldMap` arcs) so All-waves totals match across accounts when the API flips sides (`planetCountriesReached.test.ts`).
- **Home Help pop-up:** toolbar **?** opens `HomeHelpPopup` with **Welcome to SameWave**, the “same moment / Ripple / Wave / no names, no profiles” intro, then the numbered 1–2–3 loop steps — **not** on the first-run `HomeWelcomePopup` welcome card (`homeHelpPopup.test.ts`).
- **Android versionCode 83** / 1.3.44.

### Build 84 (1.3.45)
- **Match: Skip / Ripple / Wave buttons reappear as soon as the active bottom photo finishes appearing** (blur-to-clear complete via `Photo.onBlurClear`) — hide on pass-tap only until that moment; **no extra delay after the photo is sharp** and no gating on HD `onSoftReady` alone. Parallel **~1s** candidate blur hold unchanged (`MATCH_CANDIDATE_RESOLVE_MS`). **Superseded 21 Dec 2026:** Chris explicitly restored Builds 67–83 snappy button timing (~0.3–0.5 s return after Skip). The ~1 s photo blur stays untouched.
- **Wave pair screen: Share discovery** uses vibrant **Wave blue** fill with **white** share icon (top chrome) and matching primary **Share discovery** button on the details sheet (`core/wavePairShareChrome.ts`, `BUILD_84_WAVE_PAIR_SHARE_MARKER`).
- **Android versionCode 84** / 1.3.45.

### Build 85 (1.3.46)
- **Ripple Feeling and Topic autocomplete:** typing multi-character prefixes (`w` → `wo` → `wond`), exact/substring labels, and aliases keeps valid matches; backspacing recovers the shorter-prefix list; clearing the field resets suggestions. Visible keyboard row budget sizes the panel only — it must not slice `filterEmotions` / `filterTopics`. Measure the text input, not the open list. Guarded by `artifacts/same-same/tests/autocompleteFilterReset.test.ts` (`samewave-build-85-autocomplete-fix`).
- **Android versionCode 85** / 1.3.46.

### Build 86 (1.3.47)
- **Match: Skip / Ripple / Wave appear together with the sharp photo** as the blur disappears. **Superseded 21 Dec 2026:** Chris explicitly restored Builds 67–83 snappy button timing. The ~1 s photo blur stays untouched.
- **Android versionCode 86** / 1.3.47.

### Build 87 (1.3.48)
- **Ripple keyboard focus-scroll:** focusing **This feels…** or the topic search lifts that box above the Android keyboard immediately, including `keyboardDidShow`, before any character is typed. Typing and clearing keep the field and suggestion rows above the keyboard. The **Send a ripple** title still does not flash on clear while the field stays focused. Guarded by `keyboardFocusScroll.test.ts` and `keyboardAvoidanceGuard.test.ts` (`samewave-build-87-keyboard-focus-scroll`).
- **Match buttons — Chris explicit decision, 21 Dec 2026:** restore Builds 67–83 (`c522f4f`) snappy Skip / Ripple / Wave timing. Buttons start visible. Skip hides them during the ~280ms pass morph; `finishPassMorph` shows them again and cancels the timer. The **500ms** safety timer (`MATCH_PASS_ACTIONS_REVEAL_MS`) brings them back if the morph never finishes. Buttons must not wait on `onBlurClear` or the preview crossfade. The **~1 s photo blur** stays untouched. This supersedes the Build 84/86 blur-gated button behavior. Guarded by executable `matchPassActions.test.ts` (`samewave-build-87-match-buttons-snappy`).
- **Android versionCode 87** / 1.3.48.

### Build 88 (1.3.49)
- **Match deck does not reload on Skip / Ripple / Wave.** Recording a seen photo updates `offeredIds` but does not re-run the deck fetch or set `load` back to `"loading"`. Buttons stay on the Builds 67–83 timer (~280–500 ms) instead of waiting on a full `/photos/candidates` reload. Guarded by `artifacts/same-same/tests/matchDeckLoad.test.ts`.
- **Small first candidates batch.** The first foreground request uses `limit` 8 (the live server clamps `?limit=` to 1–50). The deck renders as soon as that page arrives. The rest is appended in the background, and another silent top-up runs when 3 or fewer cards remain. Background fetches do not hide buttons or reset the current card. Marker `samewave-build-88-no-skip-reload-fast-first-batch`.
- **Android versionCode 88** / 1.3.49.

### Build 89 (1.3.50)
- **Skip does not flash black or ghost the previous photo.** The outgoing bottom layer stays mounted (`bottom-outgoing`) and the current bottom keeps a stable key (`bottom-current`) so Skip does not rebuild the photo. `finishPassMorph` leaves outgoing opacity at 0; the next Skip's `beginPassHold` is what sets it back to 1. Button timing, the 1 s blur, and the small first batch are unchanged. Guarded by `artifacts/same-same/tests/matchSkipFlash.test.ts` (`samewave-build-89-no-skip-flash`).
- **Android versionCode 89** / 1.3.50.

### Build 90 (1.3.51)
- **Ripple confirmation returns to Matching.** Chris approved 22 Dec 2026. After a Ripple that does **not** become a Wave, Match shows **Your Ripple is out there** for **2.5 seconds**, then advances to the next candidate already in the deck. The deck stays mounted: no `/photos/candidates` reload and no change to the Build 89 Skip transition. **Home** on that screen cancels the timer immediately and opens Home (no later jump back to Matching). If that Ripple was the last candidate, the same 2.5s confirmation opens **Home** instead of an empty Matching screen. The Wave celebration screen is unchanged. Guarded by `artifacts/same-same/tests/rippleAutoReturn.test.ts` (`samewave-build-90-ripple-auto-return`).
- **Account Waves split (PR #168):** server `GET /echoes/mine` assigns `startedByMe` from the initiator and photo owner, so Account Your Waves lists stay split correctly.
- **Android versionCode 90** / 1.3.51.

### Build 91 (1.3.52)
- **Match: tap-the-photo Report this photo.** Chris approved 22 Dec 2026 for Play Internal testing. Default Matching chrome stays Skip / Ripple / Wave plus the feeling/topic pill — **no Discover button** and **no Frost sheet**. Tap the candidate (bottom) photo to reveal the quiet ember **Report this photo** control (`kind="quiet"`, `tone="ember"`, same as `app/wave/[id].tsx`) above the bottom controls. Tap the photo again, or advance via Skip / Ripple / Wave / Report, to hide it. Reports only the other person's candidate (`backend.reportPhoto(candidateId, "inappropriate")`). After report, the candidate is marked seen and Match advances on the existing deck — no `/photos/candidates` reload, `load` stays `"ready"`, Skip morph / button timing / ~1 s blur / WaveJoin keys / Build 90 auto-return unchanged. Guarded by `artifacts/same-same/tests/matchReportPhoto.test.ts` (`samewave-match-hidden-report-photo`, `samewave-build-91-match-tap-report`).
- **Android versionCode 91** / 1.3.52.

### Build 92 (1.3.53)
- **Feeling / Topic dropdown clearance above the keyboard.** Chris reported on Android Build 91 that the suggestion list sat so close to the keyboard that only one row showed. Focusing **This feels…** or the topic field still lifts the box above the keyboard immediately (Build 87). The screen now also reserves **~200px+** under the field (4–5 suggestion rows) and adds keyboard-open ScrollView bottom padding so the list is not clipped to 1 row. Photo preview / layout stay unobstructed. Guarded by `artifacts/same-same/tests/dropdownKeyboardClearance.test.ts` (`samewave-build-92-dropdown-suggestions`).
- **Android versionCode 92** / 1.3.53.

### Build 93 (1.3.54)
- **Planet All Waves boot prefetch + AsyncStorage cache.** Hydrate `planetWaves` from account-scoped AsyncStorage (`accountKey(accountId, "planetWaves")`) at boot so Planet → All Waves paints immediately (stale-while-revalidate). Prefetch `backend.listPlanetWaves()` during boot / `runSync` without blocking inbox or My Waves, so Render can wake while the user is on Home. `AppState` exposes `planetWaves`, `planetWavesKnown`, and `refreshPlanetWaves()` and keeps `planetWaveCatalog` in sync for Wave detail opens. Sign-out and account switch clear the catalog the same way as `waves`.
- **Planet All Waves error resilience.** Planet focus refreshes in the background without wiping cached All Waves. Leaving Planet does not cancel an in-flight `listPlanetWaves()`. On fetch error, 401, or timeout, keep any previous non-empty cache and do not set `planetWavesKnown = true` with an empty list. New users with zero My Waves still see global All Waves as soon as cache/prefetch lands. Build 75 teal lines, gold vs teal ownership, Build 83 focus-loop guards, Builds 88–92 Match/Ripple rules, PR #171 18+ sign-up confirmation, and PR #172 Home Help copy stay unchanged. Guarded by `artifacts/same-same/tests/planetAllWavesCache.test.ts` (`samewave-build-93-planet-all-waves-cache`).
- **PR #171 18+ sign-up check** and **PR #172 Home Help copy** (`A fleeting glance through a window into someone else's life`) ship in this build.
- **Android versionCode 93** / 1.3.54.

### Build 94 (1.3.55)
- **18+ sign-up tickbox high-contrast styling.** Chris approved 24 Dec 2026. The **I confirm I am 18 or older** checkbox on Sign-in / Sign-up keeps size 22×22, rounded corners, hit target, label, Privacy Policy link, and Clerk auth. Unchecked: pure-white fill (`#FFFFFF`), bold dark slate border (`#1F2937`), `borderWidth: 2`. Checked: SameWave blue fill and border (`#28A0F8`) with a crisp white checkmark (`#FFFFFF`). Guarded by `artifacts/same-same/tests/ageConfirmSignUp.test.ts` (`samewave-18-plus-signup`).
- **Android versionCode 94** / 1.3.55. Includes Build 93 Planet All Waves cache/prefetch, PR #171 18+ sign-up confirmation, and PR #172 Home Help copy.

### Build 95 (1.3.56)
- **API rate limiting (`express-rate-limit`).** `/api` routes share generous IP limits so Match deck fetch, background top-up, Planet, Past moments, Ripples, and sign-in stay usable. `/api/health`, `/api/healthz`, and public boot config (`/api/public/app-config`, clerk-config, matching/daily-topic/catalog) stay exempt. Writes, `POST /api/photos`, and `POST /api/photos/:id/report` use tighter caps. `/api/moderation/login` stays at 30 requests / 15 min; `/api/admin/*` dashboard refreshes and thumbnails use a separate generous cap (2,000 / 15 min) so 8-second auto-refresh cannot 429 the Reported / Removed lists. 429 responses are JSON with `standardHeaders`. Security Patch 1 `helmet` + `trust proxy` stay in place.
- **Clerk auth + photo-hygiene on theme / recent Waves.** `GET /api/echoes/theme/:theme` and `GET /api/echoes/recent-waves` require a verified Clerk session and return only active, non-removed, non-over-reported, non-expired photos.
- **Magic-byte upload validation.** `POST /api/photos` inspects JPEG / PNG / WebP / HEIC magic bytes (and display/preview buffers). Optional voice clips must match M4A/MP4 `ftyp`, WebM, WAV, OGG, or MP3 magic bytes. Spoofed Content-Type or HTML/EXE payloads are rejected with HTTP 400 JSON.
- **Moderation Reported / Removed photos.** User reports are stored in `reports` and `photos.report_count` is recomputed from that table. The dashboard lists Reported photos from the reports join (status, count, reasons, timestamps, Keep / Remove). Removed photos (`removed` and `owner_removed`) appear in a Removed list with Restore for moderator take-downs. Patch 1 R2 purge on Remove is unchanged.
- **Startup / Planet Clerk token refresh.** Boot and resume request a fresh Clerk token (`getToken({ fresh: true })`). API calls retry once on 401 with a fresh token. Planet All Waves boot prefetch waits for that token and still keeps Build 93 AsyncStorage cache and error resilience. Authenticated `/api/*` client calls attach the Clerk Bearer header, including ripple-removed notices.
- **Android versionCode 95** / 1.3.56. Includes Builds 88–94 matching, Report, Planet cache, 18+ tickbox, EXIF-only gallery GPS, and Security Patch 1.

### Approved 23 Dec 2026 (Chris) — 18+ only, not yet a version bump
- **Privacy Policy:** live `/privacy` is a SameWave policy dated December 2026. Adults only (18+). Account sign-in via Clerk; photos with EXIF/GPS stripped and country code only; optional ~10s audio; Feelings, topics, Ripples, Waves, seen history; optional push token. Safety contact `samewaveripple@gmail.com` for UK Online Safety Act / EU DSA. In-app photo removal and account deletion. UK/EU GDPR lawful bases: contract, consent for optional audio/notifications, legitimate interest for safety.
- **Sign-up:** the sign-in / account creation screen requires **I confirm I am 18 or older** before creating an account, plus a Privacy Policy link. Returning email sign-in is unchanged. Clerk configuration is unchanged. Guarded by `artifacts/same-same/tests/ageConfirmSignUp.test.ts` (`samewave-18-plus-signup`).

---

## Automated regression tests (must stay green)

| Area | Primary test file |
|------|-------------------|
| Must-keep UI + RULES pointers | `artifacts/same-same/tests/mustKeepUi.test.ts` |
| Match black frame / placeholder | `artifacts/same-same/tests/matchNoBlackFrame.test.ts`, `matchBottomPlaceholder.test.ts`, `matchPassNoBlackGap.test.ts` |
| Match action button reveal timing | `artifacts/same-same/tests/matchPassActions.test.ts` (`MATCH_PASS_ACTIONS_REVEAL_MS`) |
| Match deck does not reload on Skip; small first batch | `artifacts/same-same/tests/matchDeckLoad.test.ts` |
| Skip black flash / ghost previous photo | `artifacts/same-same/tests/matchSkipFlash.test.ts` |
| Ripple confirmation auto-return to Matching | `artifacts/same-same/tests/rippleAutoReturn.test.ts` |
| Match hidden Report this photo (tap candidate photo) | `artifacts/same-same/tests/matchReportPhoto.test.ts` |
| Direct images header | `artifacts/same-same/tests/mustKeepUi.test.ts`, `backend.test.ts` |
| Account email | `artifacts/same-same/tests/accountSignedInEmail.test.ts` |
| Camera GPS warmup | `artifacts/same-same/tests/cameraGpsWarmup.test.ts`, `mustKeepUi.test.ts` |
| Library EXIF-only (no live GPS fallback) | `artifacts/same-same/tests/libraryPhotoGpsPolicy.test.ts`, `docs/PHOTO_LOCATION_POLICY.md` |
| Closed-release Match baseline | `artifacts/same-same/tests/matchClosedReleaseRegression.test.ts` |
| Feeling / Topic autocomplete filter + backspace recovery | `artifacts/same-same/tests/autocompleteFilterReset.test.ts` |
| Keyboard focus-scroll + TextInput overlap guard | `artifacts/same-same/tests/keyboardFocusScroll.test.ts`, `keyboardAvoidanceGuard.test.ts` |
| Feeling / Topic dropdown shows 4–5 rows above the keyboard | `artifacts/same-same/tests/dropdownKeyboardClearance.test.ts` |
| 18+ sign-up confirmation + Build 94 high-contrast tickbox | `artifacts/same-same/tests/ageConfirmSignUp.test.ts` |
| Planet All Waves boot prefetch + cache + error resilience | `artifacts/same-same/tests/planetAllWavesCache.test.ts` |
| Live Privacy Policy 18+ SameWave copy | `artifacts/api-server/src/routes/legalPrivacy.test.ts` |
| Security Patch 2 rate limit, magic bytes, echoes auth | `artifacts/api-server/src/lib/apiRateLimit.test.ts`, `magicBytes.test.ts`, `artifacts/api-server/src/routes/echoesThemeRecentAuth.test.ts` |
| Moderation Reported / Removed photos | `artifacts/api-server/src/lib/reportedPhotos.test.ts` |
| Mobile Clerk Bearer headers + 401 refresh | `artifacts/same-same/tests/clerkTokenRefresh.test.ts` |

---

*Last updated: 26 Dec 2026 — Build 95 (1.3.56): Security Patch 2 rate limiting, Clerk echoes auth, magic-byte uploads, moderation Reported/Removed fix, Clerk token refresh.*
