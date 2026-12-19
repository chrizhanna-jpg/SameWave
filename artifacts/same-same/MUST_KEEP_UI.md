# Must-keep UI (SameWave mobile)

Short checklist for coding agents: do **not** remove or regress these without explicit product approval (see repo-root **`RULES.md`** for standing policy and the full build 63–75 inventory).  
Guarded in `tests/mustKeepUi.test.ts` — run `pnpm test` in `artifacts/same-same` after UI edits. Changing or dropping an item requires updating **`RULES.md`**, this file, and **`mustKeepUi.test.ts`** in the same PR.

## Home (`app/(tabs)/home.tsx`)

- Brand mark + lake scene (`sceneFor.home`), separate frost cards for brand and actions.
- **Capture a moment** (general compose) and **Capture today's topic** (locks daily topic flow).
- `HomeIdeaChips`, optional `HomeWelcomePopup`, Account avatar in top toolbar.
- Warm GPS on tab focus (`warmLocation()`).

## Ripple (`components/ComposeRipple.tsx`, tab route)

- **Send a ripple** heading with `RippleMark` (not the wave glyph).
- Feeling / topic / sound pickers; **Upload moment** CTA.
- **No top `TodaysTopicHeading` banner** on Ripple, capture, match, or ripple-sent splash.
- When today's topic is locked: bottom **locked chip** with `ClearTopicPill` only (not a top banner).
- Location upload failure: red copy + **Open settings** (`OpenSettingsButton`) **only** when `photoLocationPermissionBlocksGps` is true — not while GPS is still warming or permission is granted.
- Library photo without GPS: `LIBRARY_GPS_REQUIRED_MESSAGE` without settings button.

## Waves (`app/(tabs)/waves.tsx`)

- **Making Waves** inbox section with received-Ripple pairing rows when non-empty.
- Empty making-waves state: **Currently no Ripples received. Ripples may arrive in a few days.** plus helper **When someone matches their moment to one of yours, it lands here.** (not legacy “Nothing to make a wave yet” heading).
- **Waves caught** section with **No Waves caught yet** when empty.

## Matching (`app/match.tsx`, `backend/http.ts`, prefetch)

- Full-screen match flow; **Offer a Ripple** / pass; post-upload cue (`POST_UPLOAD_MATCH_CUE`).
- `RippleMark` on ripple-offer stage; **no `TodaysTopicHeading`** overlay.
- **No black frames between candidates:** `shouldPaintMatchBottomPlaceholder` + `matchAwaitingDeckBottomSide` keep a blurred mirror of the top photo while the deck loads; Pass uses `bottomOutgoing` + `blurPreview` deck-preview with `onSoftReady` morph.
- **`X-SameWave-Direct-Images`** on candidate fetch (`DIRECT_IMAGES_CAPABILITY_HEADER`) so R2 display URIs resolve without per-card auth stalls.
- **`prefetchMatchDeckLead`** / `prefetchMatchCandidateImages` warm public deck-preview + HD for upcoming bottom photos before Pass.

## Planet (`app/(tabs)/map.tsx`, `components/WorldMap.tsx`)

- **My waves** / **All waves** segment control; wave + countries footer copy.
- Map threads: **gold** (`ownedByMe`) vs **teal** (others) stroke colors.
- Draw-in animation (`drawingIds`) **only for owned (gold) lines** — other users' teal lines render immediately.

## Capture (`app/capture.tsx`)

- Camera shutter waits for **`resolveCountryForCameraCapture`** (GPS before snap), with **Getting location…** status — not snap-first with deferred GPS only.

## Account (`app/account.tsx`)

- Country, notifications, legal links, version, sign out / delete account.
- **Signed in as &lt;email&gt;** above version when signed in (`useUser()` primary email).
- Photo location row with **Open settings** styled button (`OpenSettingsButton` + settings icon) when not allowed — not plain `kind="quiet"` text.

## Related files

- `components/OpenSettingsButton.tsx`, `core/photoLocationPermission.ts` (`photoLocationPermissionBlocksGps`)
- `components/TodaysTopicHeading.tsx` may remain for legacy/tests but must not mount on main flows above.