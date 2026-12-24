# Must-keep UI (SameWave mobile)

Short checklist for coding agents: do **not** remove or regress these without explicit product approval (see repo-root **`RULES.md`** for standing policy and the full build 63–75 inventory).  
Guarded in `tests/mustKeepUi.test.ts` — run `pnpm test` in `artifacts/same-same` after UI edits. Changing or dropping an item requires updating **`RULES.md`**, this file, and **`mustKeepUi.test.ts`** in the same PR.

## Home welcome (`HomeWelcomePopup`)

- **Don't show again** off: **Got it** closes for now only; show again when returning to Home or resuming the app — not a single session dismiss.
- **Don't show again** on: **Got it** persists hide via `setHomeWelcomeHidden`.

## Frost (`components/Frost.tsx`)

- Android **`kind="card"`** uses **`BlurView`** (`dimezisBlurView`) plus translucent fill — not an opaque `colors.surface` card override.

## Home (`app/(tabs)/home.tsx`)

- Brand mark + lake scene (`sceneFor.home`), separate frost cards for brand and actions.
- Top **?** / Account toolbar stays **above** the brand frost card (`sceneSpacer` + `mainColumn` — no overlap on tall Android layouts).
- **Capture a moment** (general compose) and **Capture today's topic** (locks daily topic flow).
- `HomeIdeaChips`, optional `HomeWelcomePopup`, Account avatar in top toolbar.
- Warm GPS on tab focus (`warmLocation()`).

## Feelings (`data/emotions.ts`, `allowedEmotions.ts`)

- **Funny** (`funny`) remains for stored ripples; **Laughing** and **Delicious** are separate ids with full type-ahead aliases (food/comedy everyday words).

## Ripple (`components/ComposeRipple.tsx`, tab route)

- **Send a ripple** heading with `RippleMark` (not the wave glyph).
- Feeling / topic / sound pickers; **Upload moment** CTA.
- **Feeling and Topic autocomplete (Build 85):** typing prefixes such as `w` → `wo` → `wond` keeps label matches (Wonder stays listed); backspace restores the shorter-prefix suggestions; clearing the field resets the list. Do not slice matches to the keyboard row budget (`autocompleteFilterReset.test.ts`).
- **Keyboard focus-scroll (Build 87):** focusing **This feels…** or the topic field scrolls that box above the keyboard immediately, before typing. Clearing text while focused must not drop the box back onto the keyboard. Every `TextInput` surface keeps keyboard protection (`keyboardFocusScroll.test.ts`, `keyboardAvoidanceGuard.test.ts`).
- **Dropdown clearance (Build 92):** with the keyboard open, Feeling and Topic suggestion lists keep **4–5 rows** visible (about 200px+ of dropdown space). Scroll the focused field high enough and keep extra ScrollView bottom padding so the list is not clipped to a single row (`dropdownKeyboardClearance.test.ts`, `samewave-build-92-dropdown-suggestions`).
- **No top `TodaysTopicHeading` banner** on Ripple, capture, match, or ripple-sent splash.
- When today's topic is locked: bottom **locked chip** with `ClearTopicPill` only (not a top banner).
- Location upload blocked for missing region: **front-and-center `GpsAccessModal`** (`upload` variant) with **Allow GPS permission**, **Turn on phone GPS**, and **Open app permissions** as needed — never scroll-bottom text-only dead ends.
- Library photo without GPS on Ripple, Camera, and Home: **`GpsAccessModal`** (`library` variant) when phone GPS or permissions block reading EXIF; **`LibraryPhotoNoGpsModal`** when access is fine but the file has no embedded coordinates (**Choose another photo** / **Take a photo instead** / **Close**). Upload gate still uses **`GpsAccessModal`** (`upload` variant).

## Waves (`app/(tabs)/waves.tsx`)

- **Wave badge (Build 81):** tab badge and **Waves caught** new-Wave mark apply only when the other phone completed the mutual Wave (`startedByMe !== false` from API). Accepting a received Ripple on this device must not badge that Wave (see `waveEligibleForUnreadNotification`, `markSelfAcceptedWaveQuiet` in AppState).
- **Make a wave accept (Build 82):** **Wave** on a received Ripple must navigate straight into the Wave ceremony/detail — no Waves-tab flash during sync and no Match **Skip / Wave** chrome after the celebration (`inboxAcceptFlow`, `findWaveForInboxRoute`, inbox close replaces to Waves tab).
- **Making Waves** inbox section with received-Ripple pairing rows when non-empty.
- Empty making-waves state: **Currently no Ripples received. Ripples may arrive in a few days.** plus helper **When someone matches their moment to one of yours, it lands here.** (not legacy “Nothing to make a wave yet” heading).
- **Waves caught** section with **No Waves caught yet** when empty.

## Matching (`app/match.tsx`, `backend/http.ts`, prefetch)

- Full-screen match flow; **Offer a Ripple** / pass; **no** post-upload headline overlay on the user's photo (Build 80 — Chris removed `POST_UPLOAD_MATCH_CUE` text, 20 Dec 2026).
- Bottom actions: **`Skip`** under Pass disc, **`Ripple`** or **`Wave`** under the offer disc (small caption, single line, capped font scaling).
- `RippleMark` on ripple-offer stage; **no `TodaysTopicHeading`** overlay.
- **No black frames between candidates:** `shouldPaintMatchBottomPlaceholder` + `matchAwaitingDeckBottomSide` keep a blurred mirror of the top photo while the deck loads; Pass uses `bottomOutgoing` + `blurPreview` deck-preview with `onSoftReady` morph.
- **Skip / Ripple / Wave chrome (Chris, 21 Dec 2026):** restore Builds 67–83 snappy timing. Buttons start **visible**. Skip hides them during the ~280ms pass morph; `finishPassMorph` shows them again. A **500ms** safety timer brings them back if the morph never finishes. Buttons must not wait on blur-clear. Parallel ~1s candidate blur hold unchanged (`matchPassActions.test.ts`, `samewave-build-87-match-buttons-snappy`). This supersedes the Build 84/86 blur-gated reveal.
- **Build 88:** Skip / Ripple / Wave must not reload `/photos/candidates` or hide the buttons behind `load="loading"`. The first request is a small batch (`limit` 8). Further cards append in the background without resetting the current card. Marker `samewave-build-88-no-skip-reload-fast-first-batch`.
- **Build 89:** Skip must not flash a black frame or ghost the previous blurred photo. The outgoing layer stays mounted and fades to 0; `finishPassMorph` does not snap it back to full opacity. Marker `samewave-build-89-no-skip-flash`.
- **Build 90 (Chris, 22 Dec 2026):** after **Ripple** (not Wave), show **Your Ripple is out there** for **2.5s** (`RIPPLE_SENT_CONFIRM_MS`), then return to the **next candidate already in the deck** — no `/photos/candidates` reload and no black-frame Skip regression. **Home** cancels that timer and leaves for Home immediately. If no candidate remains, go **Home** instead of an empty Matching screen. Wave celebration is unchanged. Marker `samewave-build-90-ripple-auto-return`.
- **Build 91 tap-the-photo Report (Chris, 22 Dec 2026):** default Match chrome stays Skip / Ripple / Wave + feeling/topic pill — **no Discover button**. Tap the candidate photo to reveal quiet ember **Report this photo**; tap again or advance to hide. Reports only the candidate photo. After report, advance on the existing deck with no candidates reload. Markers `samewave-match-hidden-report-photo`, `samewave-build-91-match-tap-report`.
- **`X-SameWave-Direct-Images`** on candidate fetch (`DIRECT_IMAGES_CAPABILITY_HEADER`) so R2 display URIs resolve without per-card auth stalls.
- **`prefetchMatchDeckLead`** / `prefetchMatchCandidateImages` warm public deck-preview + HD for upcoming bottom photos before Pass.

## Wave pair (`app/wave/[id].tsx`)

- **Share discovery (Build 84):** when share copy is available, top **share** disc and details-sheet **Share discovery** use **Wave blue** fill (`colors.brandBlue`) with **white** icon/label — not soft sage / slate chrome (`wavePairShareChrome.ts`).
- **Report this photo:** hidden until swipe up / **Discover** opens the details sheet; quiet ember control inside the sheet (`Report this photo` / `Reported`).

## Planet (`app/(tabs)/map.tsx`, `components/WorldMap.tsx`)

- **My waves** / **All waves** segment control; wave + countries footer copy.
- Map threads: **gold** (`ownedByMe`) vs **teal** (others) stroke colors.
- Draw-in animation (`drawingIds`) **only for owned (gold) lines** — other users' teal lines render immediately.
- Tapping another user's Wave on **All waves** opens Wave detail (not "This Wave isn't here"); **Undo Wave** in details only when the viewer is in the pair.
- **All Waves cache (Build 93):** hydrate global Waves from account-scoped AsyncStorage and boot prefetch so All Waves paints before the network returns. A failed refresh must keep the cached listing. New users with empty My Waves still see global All Waves (`planetAllWavesCache.test.ts`, `samewave-build-93-planet-all-waves-cache`).

## Capture (`app/capture.tsx`)

- **Snap-first shutter:** capture immediately on tap (no blocking **Getting location…**); attach **`peekWarmCoords()`** when ready; **`warmLocation()`** on screen and after snap; region resolves at Ripple upload. Keep blank-capture retry guard and library EXIF GPS requirement.
- Library pick without embedded GPS: **`GpsAccessModal`** or **`LibraryPhotoNoGpsModal`** over the camera (not buried below the scroll / viewfinder), per Build 80 rules above.

## Sign-in / account creation (`app/sign-in.tsx`)

- **18+ confirmation (Chris, 23 Dec 2026):** before creating an account, the screen shows **I confirm I am 18 or older** and a **Privacy Policy** link to `https://samewave.onrender.com/privacy`. Google account creation and email sign-up require that confirmation. Returning email sign-in for an existing account stays available. Marker `samewave-18-plus-signup` (`ageConfirmSignUp.test.ts`).
- **18+ tickbox contrast (Chris, 24 Dec 2026, Build 94):** unchecked box is pure white (`#FFFFFF`) with a bold dark slate border (`#1F2937`, width 2); checked box is SameWave blue (`#28A0F8`) with a white checkmark (`#FFFFFF`). Size, label, Privacy Policy link, and Clerk auth stay unchanged.
- Keep **Continue with Google**, **Use email instead**, email code, and the existing keyboard lift for the sign-in card.

## Account (`app/account.tsx`)

- Country, notifications, legal links, version, sign out / delete account.
- **Signed in as &lt;email&gt;** above version when signed in (`useUser()` primary email).
- Photo location row with **Open settings** styled button (`OpenSettingsButton` + settings icon) when not allowed — not plain `kind="quiet"` text.
- **Account Waves lists (PR #168):** **Waves you made** and **Waves other people sent you** stay split; server `startedByMe` uses the initiator and photo owner.

## Related files

- `docs/PHOTO_LOCATION_POLICY.md` — gallery **EXIF-only** (no live GPS fallback); camera and Planet live GPS
- `core/libraryPhotoGpsPolicy.ts`, `tests/libraryPhotoGpsPolicy.test.ts`
- `components/OpenSettingsButton.tsx`, `core/photoLocationPermission.ts` (`photoLocationPermissionBlocksGps`)
- `components/TodaysTopicHeading.tsx` may remain for legacy/tests but must not mount on main flows above.