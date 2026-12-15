# SameWave — functional specification (concept level)

Plain-language guide to what the mobile app does and how it talks to hosted services. Written for teammates who are not developers. Based on the current code in `artifacts/same-same` (Expo app) and `artifacts/api-server` (HTTP API on Render) on the repository **`main`** branch. Feature branches (for example match prefetch work) may ship a higher `versionCode` in `app.json` before `main` catches up — always check that file on the branch you are testing.

**App identity (from `app.json` on `main`):** SameWave · Android package `echo.samewaveripple.app` · version name and `versionCode` change with each release.

**Hosted production API hostname:** `https://samewave.onrender.com` (also the default when the app has no override).

---

## 1. Core user flow (end to end)

```mermaid
flowchart TD
  open[Open SameWave] --> signedIn{Clerk session?}
  signedIn -->|No| signIn[Sign in — Google or email code]
  signIn --> starting[Starting — profile, sync]
  signedIn -->|Yes| starting
  starting --> home[Home — daily topic, capture]

  home --> capture[Camera — live GPS]
  home --> gallery[Gallery — EXIF GPS]
  capture --> gpsOk{Location on photo?}
  gallery --> gpsOk
  gpsOk -->|No| gpsBlock[Block upload + fix guidance]
  gpsOk -->|Yes| ripple[Ripple — feeling, topic, send]
  ripple --> upload["POST /api/photos"]
  upload --> match[Match — your photo on top]

  match --> decision{Pass or Ripple?}
  decision -->|Pass| match
  decision -->|Ripple| echo{Mutual wave?}
  echo -->|Pending| outbox[Ripples sent — waiting]
  echo -->|Mutual| wave[Wave detail / ceremony]

  home --> wavesTab[Waves — inbox and caught]
  home --> past[Past moments — mine, reactivate]
  wavesTab --> match
  past --> match
```

### 1.1 Sign up and sign in (Clerk)

- **What triggers it:** Opening the app without a valid Clerk session, or after sign-out. `GateRedirect` sends most routes to `/sign-in`.
- **Step by step:**
  - The app loads Clerk using a **publishable key** baked into the EAS build or fetched from `GET /api/public/clerk-config` if the build has no key yet.
  - **Google:** “Continue with Google” runs an OAuth flow. The return URL differs in **Expo Go** (`exp://` / `exps://` via `callback`) vs installed builds (`echo.samewaveripple.app://callback`) so the Play Store app does not steal the redirect in Expo Go.
  - **Email:** User enters email → receives a one-time code → enters code. Sign-in vs sign-up is chosen automatically via Clerk’s legacy email APIs.
  - On success, Clerk issues a **short-lived session**; the app calls `getToken()` and sends `Authorization: Bearer …` on every API request.
  - **Post-sign-in gate:** `/starting` runs while the app loads profile country (`GET /api/users/me`), syncs inbox/waves, and finishes boot. Then Home (`/(tabs)/home`) opens.
- **Data movement:** Phone ↔ Clerk (auth only). Phone ↔ Render API (profile, photos, waves) with Clerk bearer token. Profile rows live in **Neon Postgres** behind the API.
- **Things to watch:**
  - Clerk publishable keys are public by design, but **secret keys** must never appear in the app or this repo’s docs.
  - OAuth redirect URLs must match what Clerk allows, or Google sign-in fails silently or loops.
  - Tokens expire quickly; a 401 triggers one retry with a fresh token.
  - Signing into a different Clerk account on the same phone switches `accountId`; local caches are scoped per account where implemented.

### 1.2 Taking a photo (camera) and picking from gallery

- **What triggers it:** Home → **Capture** (camera) or **Choose from photos** / library paths on Home, Capture, or Ripple tab.
- **Camera (`/capture`):**
  - Requests camera permission if needed (“Allow camera” or opens system Settings).
  - Before shutter: reads **live GPS** (not home country) with a timeout; on failure shows a specific message and **Open Settings** or **Turn on location** when applicable (see §Photo location rule).
  - Takes picture, crops to the same aspect ratio as Match/Wave photos, stores a **draft** on the phone, navigates to **Ripple** tab to compose.
- **Gallery:**
  - Uses the system photo picker / media library.
  - Reads **EXIF GPS** from the chosen image (and on Android may need **media location** permission). If GPS is missing, shows `LIBRARY_GPS_REQUIRED_MESSAGE` (no Settings button on that path today).
  - Draft photo is stored locally until upload or abandon.
- **Data movement:** GPS / EXIF stay on device until upload; image bytes are prepared on device (display + smaller deck-preview JPEGs for upload body).
- **Things to watch:**
  - Screenshots and shared copies often have no GPS — users need a camera-original with location.
  - Home country on the profile must **not** substitute for photo GPS on new uploads.

### 1.3 Uploading a moment (Ripple)

- **What triggers it:** Ripple tab (`ComposeRipple`) with draft photo plus required **feeling** and **topic** (and optional song / recorded sound if server flag allows).
- **Step by step:**
  - User picks topic/feeling/song; can lock **Today’s topic** when started from Home’s daily prompt.
  - For **Today’s topic** uploads, the app may **wait up to ~60 seconds** for `GET /api/config/daily-topic` (retries while Render cold-starts) so the server’s topic wins over stale cache.
  - **Send** → `POST /api/photos` with base64 JPEGs, capture country from GPS/EXIF, theme, emotion, optional audio, timestamps.
  - Server stores metadata in Postgres, bytes in **R2** (when configured) or legacy DB columns; may run AI/moderation checks (reject → user sees AI reject message).
  - Success → ripple sent splash; user can go to **Match** or return Home.
  - Optional: `X-Device-Id` header links pre-sign-in device uploads to the account when present.
- **Data movement:** Phone → Render → Neon (+ R2 objects). Clerk proves identity on every call.
- **Things to watch:**
  - Large uploads use a longer timeout; flaky networks may need retry.
  - Free-tier **photo retention** applies server-side (`expires_at`); see §Server-side settings.

### 1.4 Matching (blur → sharp, skip / ripple, your photo on top)

- **What triggers it:** Opening `/match` with the user’s active photo (after send, from Past moments reactivate, from Waves inbox “make a wave”, etc.).
- **Layout:** **Your photo is always on top**; **candidate** is on the bottom.
- **Step by step:**
  - App loads `GET /api/photos/candidates` filtered by topic/tags/feeling and excluding recently seen ids.
  - Server returns ranked candidates with image URIs (public R2 display URL and/or path to authed stream), optional inline tiny preview, scores, flags like “waved at you”.
  - **Bottom card:** shows **blurred deck-preview** immediately (public URL or inline data), then crossfades to **sharp** HD via authed `/api/photos/:id/image` when needed.
  - **Skip (pass):** `POST /api/photos/:id/vote` with `verdict: different` → next candidate with pass animation (preview-first, no black gap).
  - **Ripple (same):** `verdict: same` with `voterPhotoId` → either **pending** (waiting for them) or **mutual** → Wave formed.
  - While deciding, app **prefetches** deck-preview (and may warm HD) for the next one or two candidates.
  - **Seen candidates:** the app remembers which bottom photos were already shown for this voter photo (local state + `excludeIds` on the candidates request). The API also exposes `POST/GET /api/photos/seen` for server-side seen tracking; the mobile client today relies mainly on `excludeIds`, not those seen endpoints.
- **Data movement:** Candidate lists and votes: phone ↔ API ↔ Postgres. Images: public R2 URLs need no auth; HD stream requires Clerk session. Stock placeholder rows may use **Unsplash CDN** URLs as `uri` instead of user photos.
- **Things to watch:**
  - Anyone with a **public display/deck-preview URL** can open it in a browser (long random photo ids; URLs normally only appear to signed-in clients in API responses).
  - Authed image route returns 401 without a valid session.
  - Matching weights and “show all” behaviour come from `GET /api/config/matching` (public).

### 1.5 Waves sent and received

- **Ripples sent (outbox):** `GET /api/echoes/outbox` — you rippled someone; waiting for their response.
- **Ripples received (inbox):** `GET /api/echoes/inbox` — someone rippled you; shown on **Waves** tab under “Make a wave”.
- **Accept / dismiss inbox:** `POST /api/echoes/:id/respond` with `same` or `different` (may open Match for the pair).
- **Completed waves:** `GET /api/echoes/mine` — mutual matches; Wave detail at `/wave/[id]` with ceremony UI, kinship text, optional music, share card.
- **Undo wave:** `POST /api/echoes/:id/undo` from wave detail when allowed.
- **Data movement:** All echo/wave state in Postgres; images as above.
- **Things to watch:**
  - Inbox and wave lists are per-account; cached GET bodies must not leak across users (app clears cache on sign-out).
  - Undo and respond are irreversible in product terms — copy warns users on delete/remove paths.

### 1.6 Past moments

- **What triggers it:** Account → **Past moments** (`/account-past-moments`).
- **Step by step:**
  - Loads `GET /api/photos/mine` — user’s uploads with status, expiry, links to waves/ripples.
  - The API also has `GET /api/photos/my-journey` (journey/backup-shaped data); there is no separate “My journey” screen in the app today.
  - Rows combine API list with local **history** and pending inbox/wave linkage.
  - **Match again:** `POST /api/photos/:id/reactivate` creates a fresh active photo from an older moment.
  - **Remove upload:** `POST /api/photos/:id/remove-upload` after confirm — removes moment and linked ripples (waves already made stay).
  - **Delete photo:** `DELETE /api/photos/:id` where exposed in UI.
- **Data movement:** Postgres + R2 lifecycle; remove/delete update server rows and may delete objects.
- **Things to watch:**
  - Remove upload affects **other people’s** pending ripples on that photo — confirm copy states this clearly.
  - Expired photos may still appear in echoes the user already joined; reactivate extends life.

### 1.7 How match suggestions are shown to the user

This section describes the **Match** deck (`/match`): how the server builds `GET /api/photos/candidates`, how the app re-orders and paints cards, and what **Pass** vs **Ripple** do. It is based on `artifacts/api-server` and `artifacts/same-same` as of this branch.

#### 1.7.1 Which photos can appear as suggestions

**Server pool (`GET /api/photos/candidates`)** — a row must satisfy all of the following:

- **Status** `active` (not owner-removed, not otherwise inactive).
- **Not yours** — `user_id` ≠ signed-in user.
- **Not expired** — `expires_at` is null or in the future.
- **Not over-reported** — `report_count` strictly below **3** (`REPORT_HIDE_THRESHOLD` in server code). At or above that threshold the photo is hidden from matching (and similar lists).
- **Not a duplicate you already decided on** — excludes photos (and duplicate **content hashes**) where you already cast a permanent **`same`** vote; **`different`** (pass) votes tied to the **current voter photo session**; and rows in **`seen_photos`** for your account. Pass/session rules use `voterPhotoId` when the app sends it, else votes after the voter photo’s upload time. **Unclear without product review:** whether every code path writes `seen_photos`; the mobile app today relies mainly on **`excludeIds`** on the candidates query, not `POST/GET /api/photos/seen`.
- **Not in the client exclude list** — `excludeIds` query param (up to **200** ids per request): photos already shown or passed in this Match session, persisted locally per voter photo.
- **Content hash** not on an internal banned-prefix list (moderation).

**There is no hard server filter on capture country or continent** — location influences **scoring and client tie-breaks**, not membership in the pool.

**Topic and feeling:**

- The app sends the voter’s **topic** (resolved theme id), **feeling** (`emotion`), optional **tags**, **shapes**, **subjects**, and **musicGenre** from the active Ripple.
- **`s:…` (“Something else”) free-text themes** are stored on upload but **do not participate** in matching (server treats theme as empty for candidates).
- Server ranks using overlap on subjects, vibe tags, theme (exact / adjacent / contains), shapes, emotion (exact; **related** feelings only when dashboard **related-feeling factor** is changed from default), same music genre, same-day topic boost (when that slider is customized), exposure penalty for over-shown photos, and a tiny random jitter. **Off-topic** rows with no subject/tag rescue get a large negative score so they sink.

**App-side filters (after the API returns):**

- Drops **stock / demo** rows (`stock_…`, `atlas_global_seed_…`, or `https://images.unsplash.com/…` URIs).
- Drops ids in **`excludeIds`** / **own photo ids** again (belt-and-braces).
- When **`showAll`** is false (see §1.7.5), drops cards that share **neither** feeling nor topic with yours (“neither” bucket).

#### 1.7.2 Order suggestions appear in

**Server (SQL):** Computes `rank_score`, dedupes by content hash, then orders **`wavedAtYou` DESC** (someone rippled you on this voter photo first), **`rank_score` DESC**, **`createdAt` DESC**, limit default **24** (max **50**).

**App (`rankMatchCandidates` in `core/matchDeck.ts`):** Re-sorts the live list:

1. **`wavedAtYou`** inbound offers first.
2. **Feeling-first closeness tiers** (highest first):
   - Tier 4 — same feeling **and** same topic  
   - Tier 3 — same feeling  
   - Tier 2 — related feeling **and** same topic  
   - Tier 1 — related feeling  
   - Tier 0 — topic only  
   - Tier −1 — neither (only when **showAll** is true; sorted **last**)
3. Within a tier: **Today’s daily topic** match → **same country** tie-break (voter **home country** from profile vs candidate **capture country** when known) → server **`score`** → **recency** (`takenAt` / `createdAt`).

**Time / place “closeness” windows** used elsewhere (e.g. Wave detail copy, share card) live in `core/bonuses.ts` and `core/waveKinship.ts` — **fixed in code** (e.g. same hour / day / week / month gaps; country / continent). **They are not configurable from the moderation dashboard**, and the main Match screen does **not** show the Wave kinship headline line — Match chips show **feeling and topic** (`PhotoMetaChip`).

```mermaid
flowchart LR
  api["GET /photos/candidates"]
  api --> filter[Drop stock + own + excluded]
  filter --> tiers[Feeling-first tiers]
  tiers --> tie[Daily topic / country / score / recency]
  tie --> deck[Bottom card queue]
```

#### 1.7.3 What the user sees on Match

- **Layout:** **Your Ripple photo is always the top** half; the **suggestion is the bottom** half (`WaveJoin`).
- **Bottom card load:** **Blurred deck-preview** paints first (public R2 `…/deck-preview`, inline `previewUri` from API, or client-derived preview URL) — **not** a black empty frame (`blurPreview` + dark canvas).
- **Sharpen:** HD loads via public display URL and/or authed **`GET /api/photos/:id/image`**, then **crossfades** (~**220 ms**). Reveal timing uses **parallel** hold + download: sharp at **`max(download, hold)`**. Steady-state soft hold for blur-in is **~1.5 s** (`PHOTO_BLUR_IN_MS`); safety **force-reveal** if load never fires is also **1.5 s** (`PHOTO_HOLD_REVEAL_MS`). Deck-preview path uses **zero** extra preview hold (`PHOTO_BLUR_PREVIEW_HOLD_MS = 0`).
- **Prefetch:** While you view one bottom card, the app prefetches **deck-preview and HD for the next two** candidates (`prefetchMatchCandidateImages`, count **2**).
- **Pass transition:** Current bottom stays **blurred** during the morph; incoming card uses **blurPreview** so there is no black gap; optional “Finding another moment…” copy while loading.

#### 1.7.4 Pass (skip) vs Ripple

| Action | API | Effect on future deck |
|--------|-----|------------------------|
| **Pass** | `POST /api/photos/:id/vote` with `verdict: different` and optional `voterPhotoId` | Excluded for **this voter-photo session** on server; permanent exclusion also via **`excludeIds`** / local seen ledger. App advances to next card with pass animation. Network failure: app **still advances** (local exclude). |
| **Ripple** | `POST /api/photos/:id/vote` with `verdict: same` and `voterPhotoId` | Creates or updates **echo** — **`pending`** if they have not rippled back, **`mutual`** if both sides rippled → **Wave**. **`same` votes are permanent** exclusions from future candidate pools (by photo id and content hash). After Ripple from normal Match, app typically leaves for **Ripple tab** (“your Ripple is out there”). |

**Waves inbox path:** Pass / Ripple may call **`POST /api/echoes/:id/respond`** instead when deciding an inbox offer; mutual accept routes to **Wave ceremony**, not an empty Match deck.

#### 1.7.5 What moderators can change vs fixed in code

**Moderation dashboard** (`/moderation`, staff login) — **Match ranking** panel (persisted in Postgres `matching_settings`, exposed publicly as `GET /api/config/matching`):

| Setting | Meaning |
|---------|---------|
| **Show all real candidates** (`showAll`) | When off, app hides “neither” feeling/topic cards (legacy strong-only deck). When on (default), they appear last. |
| **Feeling weight** | Scales server emotion exact-match points and related-emotion bonus when factor ≠ default. |
| **Topic weight** | Scales server theme exact / adjacent / contains points. |
| **Same-day topic boost** | When changed from default, enables server same-calendar-day topic bonus vs voter capture time. |
| **Related-feeling factor** | When changed from default, enables related feeling matches on server and adjusts client tier buckets. |

Env fallbacks if no DB row: `MATCHING_SHOW_ALL`, `MATCHING_WEIGHT_EMOTION`, `MATCHING_WEIGHT_TOPIC`, `MATCHING_WEIGHT_SAME_DAY_TOPIC`, `MATCHING_RELATED_EMOTION_FACTOR` (names only — set on Render, not documented here).

**Also on dashboard (not the Match ranking sliders):** daily topic override, Android update banner, catalog extra **topics** and **feelings**, reported-photo keep/remove, etc. Those affect pickers and labeling, not the SQL exclusion rules above.

**Fixed in code (no “match sensitivity” knob found):**

- Subject / vibe / shape overlap caps and weights in candidates SQL (e.g. subject up to **15** pts, vibe **10**, shapes **10**, music **5**, exposure penalty up to **12**, off-topic **−16**).
- Report hide threshold (**3** reports).
- Feeling-first **tier order** and tie-break sequence in `rankMatchCandidates`.
- Time/place bonus windows (`bonuses.ts`) and Wave kinship tiers (`waveKinship.ts`).
- Blur, crossfade, prefetch counts, and reveal timeouts on the Match UI.
- Stock/demo filtering rules in the app.

**Unclear:** Whether a future “match sensitivity” product term was meant to map only to the dashboard weights above — the codebase uses **weights** and **showAll**, not a single `matchSensitivity` field.

---

## 2. Sub-flows and screens

### 2.1 App launch, splash, and navigation gate

```mermaid
flowchart TD
  splash[Splash — fonts, app-config] --> clerk{Session?}
  clerk -->|No| signIn["/sign-in"]
  clerk -->|Yes, booting| start["/starting"]
  clerk -->|Ready| tabs["Tabs — Home · Ripple · Waves · Planet"]
  start --> tabs
```

- **Triggers:** Cold start or resume.
- **Steps:** Splash (fonts, sounds, feature flags from `app-config`), `LaunchAuthResolve`, `bootFeatures()`, preset catalog hydrate, session load. Signed-out → sign-in. Signed-in but booting → `/starting`. Ready → Home. Tabs: **Home · Ripple · Waves · Planet**.
- **Data:** Public config from Render; Clerk on device; no PII in splash logs beyond diagnostics flags in dev.
- **Things to watch:** Render **cold start** can take tens of seconds — daily topic and first API calls retry. Free tier spin-down affects perceived “slowness”.

### 2.2 Home tab

- **Triggers:** Default signed-in landing.
- **Steps:** Shows brand, **today’s topic** (updates when daily-topic fetch completes), Capture / library entry, account avatar, optional invite-friend prompt from `app-config` `inviteUrl`. Ocean sound once per cold start. Post-send waiting redirects to Ripple tab.
- **Data:** Daily topic from server override/automation or UTC rotation in app; invite URL from public config.
- **Things to watch:** Stale topic label if server unreachable — cached override may show until refresh.

### 2.3 Ripple tab (compose)

- **Triggers:** Tab bar or after capture/library draft.
- **Steps:** Add/change photo, pick feeling/topic/song, optional **Record a sound** if `features.recordSound` is true on server. Send ripple → upload. Embedded help modals for topic/feeling.
- **Data:** Draft in memory/async on phone until send; catalog topics/feelings from `GET /api/config/catalog` (cached).
- **Things to watch:** Record sound is **off** unless Render env enables it — fail-closed on fetch errors.

### 2.4 Waves tab (inbox + caught waves)

- **Triggers:** Tab bar; push notification tap routes here (not auto-opening ceremony).
- **Steps:** Sections for **Make a wave** (inbox offers) and **Waves caught** (mutual). Help modals explain each. Tapping opens Match or Wave detail. Prefetches top thumbnails.
- **Data:** `echoes/inbox`, `echoes/mine`, local demo/sample overlays only in test builds.
- **Things to watch:** Preview/demo offers must never ship in production stores (`EXPO_PUBLIC_TEST_PHOTOS`, `EXPO_PUBLIC_DEMO_INBOX` gated).

### 2.5 Planet tab (map)

- **Triggers:** Tab bar; map stays mounted (not destroyed when switching tabs).
- **Steps:** **World map** plots wave points by **capture country** (not home country). Toggle **My waves** vs broader scope. Country picker can focus map; first-visit may prompt home country focus. Optional sample waves on test builds only.
- **Data:** Wave list from synced app state (from API); coordinates derived from country centroids / wave metadata, not continuous live tracking.
- **Things to watch:** Map is illustrative (country-level), not precise GPS sharing with other users.

### 2.6 Match from inbox (“Make a wave”)

- **Triggers:** User opens an inbox offer from Waves tab.
- **Steps:** Match screen with **your** inbox photo on top and **their** photo as candidate; decision uses same vote endpoints; mutual → wave ceremony route.
- **Data:** Same as matching; may skip fresh candidate fetch when session says inbox decision is in progress.
- **Things to watch:** Correct orientation (mine vs theirs) is client-normalized — bugs here show wrong photo on wrong side.

### 2.7 Wave detail and ceremony (`/wave/[id]`)

- **Triggers:** Opening a caught wave.
- **Steps:** Full-screen join animation, kinship facts, topic/feeling chips, optional audio clips, mute toggle, share/discover card, invite friend after delay, undo wave, report flows as implemented.
- **Data:** `GET /api/echoes/pair?a=&b=` for vibe/audio metadata; images authed or public URLs.
- **Things to watch:** Ceremony audio auto-play policies and muted state are local UX choices — respect user sound preferences.

### 2.8 Account screen

- **Triggers:** Home avatar or navigation to `/account`.
- **Steps:** Shows signed-in email (from Clerk), **home country** scene, links to **Past moments**, **Ripples you sent** (`/account-your-ripples` — outbox-style rows, hides pairs that already became Waves), **Waves you created** / **Waves from others** list entries (`/account-your-waves`), notifications toggle, photo location status row (Android/iOS), legal links (privacy/terms/deletion on API host), app version label, delete account, sign out.
- **Data:** Clerk user object; country from API; notification pref in local storage; push permission from OS.
- **Things to watch:** Delete account is permanent (`DELETE /api/users/me`) — confirm dialog is explicit.

### 2.9 Sign out and sign in again (account switching)

- **Triggers:** Account → Sign out; or Clerk session invalid.
- **Steps:** Clerk `signOut()`, clear API GET cache, reset local session-dependent state, redirect to sign-in. New sign-in → new `accountId` → bootstrap again. No multi-account UI; switching accounts is sign-out then sign-in as someone else.
- **Data:** Clerk session cleared on device; server data unchanged.
- **Things to watch:** Leftover AsyncStorage caches (daily topic, features) may briefly show previous account’s cached **non-user** public config until refreshed — user-specific lists are refetched on boot.

### 2.10 Home country and country change

- **Triggers:** First boot may collect country via `/country` or change flows; Account links to change country.
- **Steps:** `PATCH /api/users/me` with `countryCode`. Used for scene art and map context — **not** for upload location gate.
- **Data:** Postgres user row.
- **Things to watch:** Confusing if teammates think home country sets match location — matching uses **capture country** on each photo.

### 2.11 How it works / onboarding

- **Triggers:** Optional route `/how-it-works` (allowed when signed in).
- **Steps:** Static explainer content in app.
- **Things to watch:** Keep copy aligned with actual Ripple/Wave vocabulary.

### 2.12 Notifications (push)

- **Triggers:** After ripple/wave events server-side; user enables in Account; OS permission prompt.
- **Steps:** App registers Expo push token via `POST /api/push-tokens`. Server sends via Expo push service. Tap opens **Waves tab** (not auto wave ceremony). If OS denies permission, rate-limited nudge modal can suggest Settings.
- **Data:** Token stored in Postgres linked to user; Expo delivers notification payload.
- **Things to watch:** Push tokens are secrets-ish — treat DB and logs carefully. Users without notification permission still see in-app inbox dots/lists.

### 2.13 Update banner (in-app)

- **Triggers:** App launch and resume; compares installed Android `versionCode` to `android.latestVersionCode` from `GET /api/public/app-config`.
- **Steps:** If installed code **strictly less than** latest, shows slim dismissible banner with message (server `updateMessage` or default **“A new version of SameWave is ready”**). Tap → Play Store listing. Dismiss snoozes until next cold start for that latest code.
- **Who sees it:** Android installed builds (not when current ≥ latest). Expo Go uses manifest `versionCode` from SameWave config for comparison, not Expo Go’s own version.
- **Server source order:** Moderator DB override (`android_latest` table) → Render env vars (`ANDROID_LATEST_VERSION_CODE`, etc.) → bundled `config/android-latest.json`. **Typical state:** bundled/latest env often **below** the newest app build, so banner is **off** on the newest testers until moderators raise latest in DB or env.
- **Things to watch:** Mis-set latest code nags everyone; setting latest too low hides important update prompts.

### 2.14 Daily topic selection

```mermaid
flowchart LR
  fetch["GET /api/config/daily-topic"] --> override{Moderator override?}
  override -->|Yes| appOverride[App shows override id]
  override -->|No| auto{Server automation?}
  auto -->|Yes| appAuto[automatedTopicId / feeling]
  auto -->|No| utc[UTC calendar rotation in app]
```

- **Automatic client rotation:** If server sends no override, topic rotates daily from a built-in pool by **UTC calendar day** (house/garden topics first in rotation).
- **Server manual override:** Moderator sets `overrideTopicId` (e.g. `christmas_holidays` for “Christmas & holidays”) — app replaces Today’s label everywhere after fetch.
- **Server automation:** When enabled, server picks topic/feeling from upload counts over a window; API exposes `automatedTopicId` / `automatedFeelingId` when override is null.
- **Waiting for server:** Client retries `GET /api/config/daily-topic` up to **~60 s** total (12 s per attempt, gaps between). Cached prior day in AsyncStorage can show until fetch succeeds. Upload on Today’s topic waits for this fetch when required.
- **Data:** Public endpoint; override stored in Postgres on server.
- **Things to watch:** UTC midnight changes topic even if local evening; offline users see cached override or UTC fallback.

### 2.15 Matching speed behaviour (blur, prefetch, links)

```mermaid
sequenceDiagram
  participant M as Match UI
  participant R2 as Public deck-preview
  participant API as Authed HD image
  participant N as Next candidates
  M->>R2: Paint blur immediately
  par Load HD
    M->>API: Bearer GET /photos/:id/image
  and Prefetch
    M->>N: Warm next 2 previews + HD
  end
  M->>M: Crossfade sharp max download ~1.5s hold
```

- **Blur first:** Bottom candidate uses **deck-preview** URL (`…/photos/{uuid}/deck-preview` on R2) or tiny inline `data:` preview from candidates JSON — intentionally **not** waiting on authed HD first.
- **Sharp crossfade:** HD from `/api/photos/:id/image` with bearer token, crossfaded ~220 ms.
- **Prefetch:** While viewing one candidate, app warms next candidates’ deck-previews (public only on prefetch path).
- **Pass animation:** Holds blur during transition; avoids black frames documented in regression tests.
- **Things to watch:** Prefetch increases bandwidth; public previews are world-readable if URL leaks.

### 2.16 Server-side settings (app-config, feelings catalog, retention)

- **`GET /api/public/app-config`:** Android latest version + Play URL + optional `updateMessage`; `inviteUrl`; `features.recordSound`. Cached ~30 s on server/CDN behaviour; app caches locally too.
- **`GET /api/config/catalog`:** Active extra topics and feelings for pickers (plus built-ins in app).
- **`GET /api/config/matching`:** Ranking weights and show-all flag for candidate scoring.
- **Photo retention:** Render env `PHOTO_RETENTION_DAYS` (example value **90** in `.env.render.example`; code default in library is 7 if unset). Sets `expires_at` on free-tier uploads; cleanup job purges expired. **Pro** users (schema support) may have no expiry. Privacy copy on API legal pages reflects configured days.
- **Moderation page:** Hosted HTML at `/moderation` for staff (separate login) to adjust Android latest banner, daily topic, etc.
- **Things to watch:** Retention job misconfiguration could delete photos early or keep storage costs high. Feature flags fail **closed** (off) if config fetch fails.

### 2.17 Deleting, hiding, and reporting photos

- **Remove upload:** User-initiated, clears ripples on that photo (see Past moments).
- **Delete photo / account:** Harder delete paths on server; account delete removes user-owned data per API implementation.
- **Report:** `POST /api/photos/:id/report` — increments report count; server may hide from others at threshold (`REPORT_HIDE_THRESHOLD` in server code).
- **AI / moderation reject:** Upload may fail before save with user-visible reject message.
- **Things to watch:** Report abuse and false reports need moderator process outside the app.

### 2.18 Topic review and catalog extras

- **Triggers:** Staff/moderation flows and `topic-review` route where enabled; public catalog merges DB “extra” topics/feelings with app built-ins.
- **Things to watch:** Unknown topic ids from server are ignored client-side for daily override safety.

### 2.19 Invite friend

- **Triggers:** After wave ceremony or deferred to Home; uses `inviteUrl` from app-config (often Play Store listing).
- **Steps:** Prompt with link; one-time flags in local prefs.
- **Things to watch:** Empty `INVITE_URL` env can hide prompt — intentional for some environments.

### 2.20 Legal and privacy pages

- **Triggers:** Account links open in browser: `{apiOrigin}/api/privacy`, `/api/terms`, `/api/data-deletion`.
- **Data:** Static HTML from API; mentions retention days from server config.
- **Things to watch:** Must stay accurate when retention or data processors change.

### 2.21 OAuth callback route

- **Triggers:** `/callback` after Google OAuth or email deep link.
- **Steps:** Completes Clerk session handoff, then post-sign-in navigation.
- **Things to watch:** Misconfigured redirect URIs break sign-in only on some platforms (Expo Go vs Play build).

### 2.22 Development / preview-only behaviours

- **`EXPO_PUBLIC_TEST_PHOTOS=1`:** Sample photos on map/match/account; never production Play profile in `eas.json`.
- **`EXPO_PUBLIC_DEMO_INBOX=1`:** Demo inbox cards in dev.
- **`EXPO_PUBLIC_EXPO_GO_PREVIEW_SKIP_SIGN_IN`:** Set by Expo Go preview script only — skips sign-in for UI preview (not production).
- **`EXPO_PUBLIC_UI_SHOTS`:** UI screenshot builds.
- **`EXPO_PUBLIC_WAVE_PHOTO_TRACE`:** Debug logging for photo slot issues.
- **Things to watch:** These flags must not ship enabled to real users — they mix fixture data with real API.

### 2.23 EAS builds and over-the-air (OTA)

- **EAS profiles:** `development`, `preview`, `internal APK`, `production` AAB — env vars set per profile in `eas.json`.
- **OTA:** `expo-updates` URL points at Expo’s update service; `checkAutomatically: NEVER` in app config — builds do not silently pull OTA unless workflow changes.
- **Things to watch:** OTA cannot change native permissions or Clerk native setup — store builds still required for those.

### 2.24 Stock / bundled imagery (Unsplash)

- **Bundled scene photos** on sign-in/starting (local JPEGs; attribution under `assets/scenes/ATTRIBUTION.md`).
- **Test sample photos** under `assets/test-photos/` when test flag on — not live user data.
- **Legacy `backend/sample.ts`:** Uses `images.unsplash.com` URLs for **unit tests only** — not imported by production app paths for real matching.
- **Things to watch:** Do not confuse sample map pins with production privacy posture.

---

## 3. Photo location check (release rule — 15 Dec 2026)

**Rule:** Every Expo preview and internal build test must verify **camera** and **gallery** photos use location from the **photo itself** (camera GPS or library EXIF), not phone region or profile home country. If location is missing, the app must show how to fix permissions (camera) or clear library guidance (gallery).

### 3.1 Camera behaviour (code)

- On shutter, app calls `resolveCountryForCameraCapture` with timeout (`CAPTURE_FIX_TIMEOUT_MS`).
- **Permission denied:** Message explains SameWave needs location for the map; button **Open Settings** → `Linking.openSettings()`.
- **Location services off:** Message asks user to turn on Location; button **Turn on location** → device location settings.
- **No GPS fix in time:** Message to wait for GPS; no settings button.
- Upload uses `requireGpsCaptureCountry` — **no fallback** to home country.
- Generic camera message constant: `PHOTO_GPS_REQUIRED_MESSAGE` in `core/captureCountry.ts`.

### 3.2 Gallery behaviour (code)

- Picker resolves coordinates from EXIF / Android media location pipeline (`chooseFromLibrary`, `libraryMissingGps`).
- If missing: shows **`LIBRARY_GPS_REQUIRED_MESSAGE`** — explains Android **media location** permission and **Camera → Save location**; notes screenshots/shared copies often lack GPS.
- **No “Open Settings” button** on this path today (library message only).
- Same upload gate: no home-country fallback.

### 3.3 Account → photo location row

- On supported platforms, Account shows whether **foreground location** and **media location** (Android) are granted, with link to fix (`PHOTO_LOCATION_FIX_LABEL`).

### Things to watch (location)

- Android 10+ redacts EXIF unless `ACCESS_MEDIA_LOCATION` is granted — users must enable media location and pick originals.
- iOS library permission wording is separate from Android media location.
- QA must test **both** paths, not assume country picker equals photo location.

---

## 4. String, link, and configuration reference

Public hostnames and paths are listed here. **Secret values are never documented** — only names and where they are configured (Render environment, EAS profile `env`, Clerk Dashboard, Neon dashboard, Cloudflare R2, local `.env` for development).

### 4.1 API base and health

| Item | What it is | Why it matters |
|------|------------|----------------|
| `https://samewave.onrender.com` | Default production API origin | All `/api/…` calls unless overridden |
| `EXPO_PUBLIC_API_URL` / `EXPO_PUBLIC_HOSTED_API_URL` | App: API origin | Set in EAS `eas.json` per profile |
| `EXPO_PUBLIC_DEV_API_URL` | App: local API in `__DEV__` only | Points Metro builds at a laptop server |
| `EXPO_PUBLIC_DOMAIN` | App: derive `https://{domain}` if URL unset | Convenience for hosted name |
| `GET /api/healthz` (aliases `/health`, `/api/health`) | Liveness | Render health checks; no auth |

**Security:** Health endpoints are public by design; they must not leak secrets (current code returns simple ok / status booleans).

### 4.2 Authentication (Clerk)

| Item | What it is | Why it matters |
|------|------------|----------------|
| `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY` | App Clerk publishable key | Required for sign-in UI |
| `CLERK_PUBLISHABLE_KEY` | API public clerk-config | Served at `GET /api/public/clerk-config` |
| `CLERK_SECRET_KEY` | API only (**Render secret**) | Validates JWTs server-side — never in app |
| `EXPO_PUBLIC_CLERK_PROXY_URL` | App: optional Clerk proxy | Production live keys only; `none` disables |
| `EXPO_PUBLIC_CLERK_SSO_REDIRECT` | App: force OAuth return URL | Debugging / special clients |
| Package scheme `echo.samewaveripple.app` | OAuth redirect on installed app | Must match Clerk allowlist |
| `/api/__clerk` | API Clerk proxy path (when proxy enabled) | Live publishable keys only; off for test keys |

**Security:** Only publishable keys belong in the mobile binary. Secret key compromise = full account impersonation risk on API.

### 4.3 Core authenticated API paths (prefix `{origin}/api`)

| Path | Purpose |
|------|---------|
| `GET /users/me` | Profile country and boot |
| `PATCH /users/me` | Update home country |
| `DELETE /users/me` | Delete account |
| `POST /photos` | Upload moment |
| `GET /photos/mine` | Past moments list |
| `DELETE /photos/:id` | Delete photo |
| `POST /photos/:id/remove-upload` | Remove upload + ripples |
| `POST /photos/:id/reactivate` | Match again from archive |
| `POST /photos/:id/report` | Report photo |
| `GET /photos/candidates?...` | Match deck |
| `POST /photos/seen` / `GET /photos/seen` | Server seen tracking (optional; app primarily uses `excludeIds`) |
| `GET /photos/my-journey` | Journey backup payload (no dedicated app screen today) |
| `POST /photos/:id/vote` | Skip or ripple (`same` / `different`) |
| `GET /photos/:id/image` | **Authed** HD image stream |
| `GET /echoes/inbox` | Ripples received |
| `GET /echoes/outbox` | Ripples sent |
| `GET /echoes/mine` | Waves caught |
| `POST /echoes/:id/respond` | Accept/dismiss inbox |
| `POST /echoes/:id/undo` | Undo wave |
| `GET /echoes/pair?a=&b=` | Wave detail vibes/audio |
| `POST /push-tokens` / `DELETE /push-tokens` | Push registration |

**Security:** All except public routes below require `Authorization: Bearer` Clerk session. Image route checks ownership/expiry/report rules per server SQL.

### 4.4 Public config API paths

| Path | Purpose |
|------|---------|
| `GET /api/public/app-config` | Update banner, invite URL, feature flags |
| `GET /api/public/clerk-config` | Publishable key fallback |
| `GET /api/public/backend-status` | Ops booleans (DB reachable, keys configured) — no secret values |
| `GET /api/config/daily-topic` | Topic override / automation ids |
| `GET /api/config/catalog` | Extra topics & feelings |
| `GET /api/config/matching` | Match ranking config |

**Security:** Public read-only; do not put secrets in JSON responses. Daily topic and matching affect all users — moderator access must be protected.

### 4.5 Photo storage URLs (R2)

| Item | What it is | Why it matters |
|------|------------|----------------|
| `R2_PUBLIC_BASE_URL` | Render env — public bucket base | Required with other `R2_*` vars to store bytes in R2 |
| `{base}/photos/{uuid}/display` | Public full-size display object | Used in API responses; blur derives preview sibling |
| `{base}/photos/{uuid}/deck-preview` | Public small blurred JPEG | Fast Match paint |
| Client constant `R2_PUBLIC_PHOTO_BASE` in `photoBlurPreview.ts` | Hardcoded public host matching production layout | Used to derive deck-preview URLs client-side |

**Security:** Public R2 URLs are **unguessable long UUIDs** but **anyone with the link** can fetch the image without signing in. Treat API responses as confidential to the session. Authed `/image` is for HD, ownership, and expiry rules.

### 4.6 Unsplash and CDN

| Item | What it is | Why it matters |
|------|------------|----------------|
| `https://images.unsplash.com/...` | Stock CDN | Tests and legacy sample helper only — not production user photos |
| Bundled `assets/scenes/*.jpg` | Local Unsplash-derived art | Sign-in / Home visuals; no network |

### 4.7 Play Store and legal links

| Item | What it is |
|------|------------|
| `https://play.google.com/store/apps/details?id=echo.samewaveripple.app` | Default Play listing |
| `PLAY_STORE_PACKAGE` `echo.samewaveripple.app` | In-app market link |
| `{apiOrigin}/api/privacy`, `/api/terms`, `/api/data-deletion` | Legal pages |

### 4.8 Expo / EAS

| Item | What it is |
|------|------------|
| EAS project id in `app.json` `extra.eas.projectId` | Expo project linkage |
| `https://u.expo.dev/{projectId}` | Updates endpoint URL |
| `runtimeVersion` policy `appVersion` | OTA compatibility grouping |
| Build profiles `development` / `preview` / `production` | Different `EXPO_PUBLIC_*` sets in `eas.json` |

### 4.9 App feature flags (client env)

| Variable | Role |
|----------|------|
| `EXPO_PUBLIC_TEST_PHOTOS` | Sample/fixture photos in dev/preview |
| `EXPO_PUBLIC_DEMO_INBOX` | Demo inbox overlay |
| `EXPO_PUBLIC_STOCK_PHOTOS_ENABLED` | Stock-related dev behaviour (off in preview/production EAS) |
| `EXPO_PUBLIC_MONETIZATION_ENABLED` | Monetization gate (off in shipped profiles) |
| `EXPO_PUBLIC_UPDATE_BANNER_TEST_LATEST` | Expo Go only: force banner for QA |
| `EXPO_PUBLIC_UI_SHOTS` | Screenshot build mode |
| `EXPO_PUBLIC_WAVE_PHOTO_TRACE` | Debug traces |
| `EXPO_PUBLIC_POST_SIGNIN_CAPTURE` | Optional boot straight into capture after sign-in (preview/dev scripts) |
| `EXPO_PUBLIC_APP_ORIGIN` | Optional web/app origin hints in `app.config.js` |
| `EXPO_PUBLIC_GIT_COMMIT` | Optional diag fingerprint in preview scripts |

### 4.10 API server environment (Render) — names only

| Variable | Role |
|----------|------|
| `DATABASE_URL` | Neon Postgres connection |
| `PORT` | Listen port (bind `0.0.0.0`) |
| `OPENAI_API_KEY` / `OPENAI_BASE_URL` | AI analysis on upload |
| `PHOTO_RETENTION_DAYS` | Free-tier lifetime |
| `PHOTO_RETENTION_CLEANUP_INTERVAL_HOURS` | Purge scheduler |
| `ANDROID_LATEST_VERSION_CODE` / `ANDROID_LATEST_VERSION_NAME` / `ANDROID_UPDATE_MESSAGE` | Update banner defaults |
| `ANDROID_PLAY_STORE_URL` | Override Play link in app-config |
| `INVITE_URL` | Invite friend link or empty to hide |
| `FEATURE_RECORD_SOUND` | `1` enables record sound in app-config |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, `R2_PUBLIC_BASE_URL` | Cloudflare R2 |
| `BACKFILL_ADMIN_TOKEN` | Protected admin scripts — never expose |
| `CLERK_*` | Auth |

---

## 5. Flow index (quick list)

0. Core flow diagram (§1 — Mermaid)  
1. Sign up / sign in (Clerk, email + Google)  
2. Post-sign-in bootstrap (`/starting`, country, sync)  
3. Home — daily topic, capture entry  
4. Camera capture + GPS gate  
5. Gallery pick + EXIF GPS gate  
6. Ripple compose + upload (`POST /photos`)  
7. Today’s topic wait for server (~60 s retries)  
8. Match — candidates, blur→sharp, skip, ripple  
8b. **How match suggestions are shown** (§1.7 — pool, tiers, Pass vs Ripple, dashboard weights)  
9. Matching prefetch + public deck-preview URLs  
10. Ripples sent (outbox)  
11. Ripples received (inbox) / Make a wave  
12. Waves caught + wave ceremony detail  
13. Past moments — list, reactivate, remove upload, delete  
14. Planet / map tab  
15. Account — country, notifications, legal, version  
15b. Account — Ripples you sent / Your waves list screens  
16. Sign out / account switch  
17. Push notifications + token registration  
18. Update banner (app-config `android.latestVersionCode`)  
19. Daily topic — UTC rotation, server override, automation, Christmas topic id  
20. Server app-config, catalog, matching config, photo retention (~90 days on Render example)  
21. Delete / hide / report photos  
22. Delete account  
23. Invite friend  
24. OAuth callback  
25. Legal pages on API host  
26. Moderation / admin HTML (Android latest, daily topic)  
27. Dev-only test photos, demo inbox, Expo Go preview skip-sign-in  
28. EAS build profiles and Expo Updates URL  
29. Unsplash / bundled scene art (non-user content)  
30. Photo location permission QA rule (15 Dec 2026)  

---

## Document maintenance

When behaviour changes in `artifacts/same-same` or `artifacts/api-server`, update the relevant section and the flow index. Re-grep this file before merge to ensure no secret literals were added (`sk_`, `DATABASE_URL=`, private keys, tokens).