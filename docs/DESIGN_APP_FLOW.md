# SameWave app flow (ripple to wave)

SameWave shows you someone on the other side of the world who captured a moment similar to yours. Send them a ripple, and if they agree it's a match, you've made a wave. Send a ripple, catch a wave.

Standalone design doc for how a Ripple becomes a Wave across two phones. Not a shipping checklist — open decisions are called out explicitly.

![SameWave flow steps 1–7](images/samewave-flow-steps-1-7.png)

## 1. App flow

The flow starts on **User 1’s phone**.

| Area | Steps | Whose phone |
| --- | --- | --- |
| **Ripple tab** | 1–3 | **User 1** only |
| **Wave tab** | 4–5 | **User 2** only |
| **Wave formed + keep** | 6–7 | **Both** phones, once a wave matches |

### The seven steps

**User 1’s phone (Ripple tab) — steps 1–3**

1. **Upload photo + tags** — User 1 captures or picks a photo, sets feeling + topic, uploads.
2. **Matching** — User 1 browses suggested similar moments.
3. **Ripple** — “Press here to send a ripple.” User 1 sends a ripple on a suggested photo.

**Notification (3 → 4)** — **Ripple notification sent to User 2’s phone**, triggered by step 3.

**User 2’s phone (Wave tab) — steps 4–5 only**

4. **Ripple notification** — User 2 gets a pending ripple notification.
5. **Two-photo card** — User 2 sees the pair (music from both pics) and presses to make a wave.

**Notification (5 → 6 / 7)** — **Wave-match notification sent to BOTH phones**, triggered by step 5, tied to steps 6 and 7.

**Both phones — steps 6–7 on wave match**

6. **Wave notification & inbox** — Both phones are notified; the wave lands in inbox / Waves caught.
7. **Wave splash** — Splash screen with both photos.

### You on top

On every two-photo screen (ripple or wave), **the phone owner’s own photo is on top**; the other person’s photo is below.

### Branches

- **No upload:** no ripple is created; Ripple tab shows its empty state.
- **Step 3 ✕:** dismisses the current suggested photo and moves to the next suggested photo to try a match. Nothing is deleted.
- **Step 5 ✕:** moves to the next pending ripple notification (back to step 4) if User 2 has more than one. If none are left, the two-photo screen closes.
- **No waves:** the ripple just stays — a resting state, not an error.

## 2. Core rules

### GPS / capture location (required)

Chris (28 Nov 23:37 UK): **“Location should always be known. The user must use photos that have GPS location. Its a must do for the app to work.”**

- Every uploaded photo **must** carry GPS location so `photos.captureCountryCode` can be set from where the photo was taken (device GPS for in-app camera, or gallery EXIF GPS).
- Photos **without** GPS (location permission denied, stripped EXIF, screenshots, etc.) **must not** upload. Do **not** fall back to the user’s home country for capture.
- Home / profile country remains separate (`users.countryCode` / `photos.countryCode` at post) and is **not** a substitute for capture location.
- **Open (wording only):** rejection message and permission-prompt copy — see Open questions (DESIGN QUESTION). The rule itself is decided.

### No AI-generated photos — only real moments

Chris (28 Nov 23:39 UK): **“We also need to stop AI photos please. They are barred. Only real moments. Maybe need to include the word real in the Facebook and app store wording.”**

- **No AI-generated photos.** SameWave is for **real moments** only — photographs of life on the same planet, not synthetic or fully AI-generated images.
- Store / Facebook listing copy should use the word **real** (exact lines TBD — see Open questions).
- **Open (enforcement):** how strictly to block AI at upload (metadata signals vs in-app camera only vs policy-only) — see Open questions (DESIGN QUESTION). The rule itself is decided; do **not** ship detection until Chris picks an approach.

### Retention

- Photo uploads **not attached** to any ripple or wave expire after **seven days**.
- Photos in a **ripple** or a **wave** are **never deleted**.
- **Ripples** persist indefinitely.
- **Waves** persist for now.
- **Exceptions:**
  1. **Owner-requested takedown** (user-driven).
  2. **Moderation / censorship removal** (policy action).

## 3. Animations

### Today

The ripple animation exists **only after send**: looping blue `RippleRings`, reused on Home, Waiting, and the launch splash. Nothing plays at the moment you press send.

A wave match plays `WaveCelebrationOverlay` (soft blue bloom + six drifting dots).

### Requirements

- **Send moment:** an animation at the moment of sending. Concepts TBD.
- **Wave-match splash:** a more rewarding animation than the current `WaveCelebrationOverlay`. Concepts TBD.
- **Country names on the wave-match splash** (Chris, 28 Nov 23:35 UK): on the **wave-match splash** (step 7), show **both people’s country names as full names** (e.g. “United Kingdom”, not `GB`). The country is **where the photo was taken** (`photos.captureCountryCode`), not the user’s home country. Every photo must have GPS so capture country is known (see Core rules).
- **Shared coincidences** on the wave-match splash (part of making it more rewarding). Show coincidences between the two users as clean, highlighted, celebratory stats:
  - same day
  - same minute
  - same hour
  - same week
  - same month
  - same year (of birth or signup)
  - same country or same location

  Concepts TBD. What each “same” compares is still open (see Open questions).

## 4. Notifications

Chris approved these on **28 Nov 2026** (his words: notification when ripples arrive; counted in Make a wave; wave-match notification to both phones). Shipping on Android first (no APNs yet).

| Notification | Trigger | Recipient | Payload (approved) |
| --- | --- | --- | --- |
| **Ripple notification** | User 1 sends a ripple (step 3) | User 2 (Android) | Title/body like “Someone tapped Ripple”; echo id; `state: pending`; deep link to Waves / Make a wave (step 4–5). Pending ripples are counted in **Make a wave** on the Waves tab. Photo thumbnail TBD. |
| **Wave-match notification** | User 2 presses wave (step 5) | BOTH User 1 and User 2 | Title/body like “Catch a Wave!”; wave id; both photo ids; deep link to the step 7 splash (`reveal=1`). User 2 also receives the push even though they just pressed wave. |

## 5. Open questions

1. **What the other person sees** in a wave when one photo is removed.
2. **Whether the wave stays on the map** after a takedown.
3. **Where a user requests a takedown**, and **who performs moderation removals**.
4. **When an upload counts as “not attached”** — e.g. a draft that was never sent (server cleanup covers uploaded photos not in any echo).
5. **Waves caught definition clash** — the narrow rule (only waves on *my* ripples) vs steps 6–7 shown on both phones.
6. **Step 7 splash timing** — immediate, or on every app start.
7. **Missing map step** from the spoken flow.
8. **Music** at steps 3 and 7.
9. **Coincidences** — what each “same” compares (ripple sent times? signup? birth date?). Birth date and precise location may not be stored today, so adding them would need new data and Chris’s approval for any new DB column. Privacy of showing location.
10. **iOS ripple / wave push** — Android ships first; APNs still TBD.
11. **DESIGN QUESTION — GPS rejection / permission copy** — what exact wording (and UX) when a photo has no GPS, and what the location-permission prompt should say. Rule is decided (must have GPS); copy is not. Proposed interim (not final): *“This photo needs a location. Use a photo taken with GPS, or allow location when you take a photo in SameWave.”*
12. **DESIGN QUESTION — AI-photo enforcement** — rule is decided (no AI; only real moments). How to enforce is open: C2PA / IPTC `trainedAlgorithmicMedia`, EXIF Software, missing Make/Model, GPS (already required), in-app-camera-only, and/or store wording only. Research + recommended approach recorded in the agent report for this question; **do not build until Chris chooses.**
13. **DESIGN QUESTION — “real” in Play Store / Facebook wording** — Chris wants the word *real* in listing copy. Proposed lines in the agent report; pick or rewrite before changing store / Facebook text.

### Resolved (short notes)

- **✕ paths on steps 3 and 5** — step 3 ✕ → next suggested photo, nothing deleted; step 5 ✕ → next pending ripple notification, else close the two-photo screen.
- **Wave photos are kept** — photos attached to a ripple or wave are never deleted (except owner takedown / moderation).
- **Seven-day cleanup** — approved 28 Nov: unattached uploads expire after 7 days; photos in a ripple or wave are never deleted by that job.
- **Ripple-arrival push** — approved 28 Nov: notify User 2 when a ripple arrives; pending count shows in Make a wave (Android first).
- **Wave-match push to both phones** — approved 28 Nov: both User 1 and User 2 get the wave-match notification (including the person who just pressed wave).
- **Country names on wave-match splash** — approved 28 Nov 23:35: show full country names on the **wave-match splash**; each name is **where the photo was taken** (`photos.captureCountryCode`). Capture comes from device GPS or EXIF reverse-geocode — **not IP / VPN**.
- **GPS required on every photo** — approved 28 Nov 23:37: location must always be known; users must use photos with GPS. No home-country fallback for capture. Resolves the former “missing capture country on splash” question (photos without GPS never upload).
- **No AI-generated photos — only real moments** — approved 28 Nov 23:39: AI photos are barred; SameWave is for real moments only. Listing/Facebook copy should include the word *real*. Enforcement method and exact listing lines remain DESIGN QUESTIONS.
