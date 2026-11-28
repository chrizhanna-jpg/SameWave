# SameWave app flow (ripple to wave)

Standalone design doc for how a Ripple becomes a Wave across two phones. Not a shipping checklist — open decisions are called out explicitly.

![SameWave flow steps 1–7](images/samewave-flow-steps-1-7.png)

## Structure

| Area | Steps | Whose phone |
| --- | --- | --- |
| **Ripple tab** | 1–3 | **User 1** only |
| **Wave tab** (Make a wave / Waves caught / celebrate) | 4–5 | **User 2** only |
| **Wave formed + keep** | 6–7 | **Both** phones, once a wave matches |

## Layout rule: You on top

On every two-photo screen (Match, Wave reveal, Waves pair tiles), **the current user’s photo is on top** of the wave seam; the other person’s photo is below. Applies to both User 1 and User 2 views.

## Retention rule

**Ripples persist indefinitely.**

- Photos that are part of a **ripple** or a **wave** are **not deleted**; they stay for now (as long as that ripple or wave exists).
- The **seven-day expiry** (pending Chris’s sign-off) applies **only** to photo uploads **not attached to any ripple or wave** — e.g. a photo uploaded or picked but never sent as a ripple.
- Waves persist indefinitely.

### Override paths

Photos in a ripple or wave are normally never deleted, but they may be removed in two cases:

1. **Owner takedown (user-driven):** the user who owns the photo asks to take it down.
2. **Moderation removal (policy action):** a censorship or moderation problem requires removal.

## The seven steps

### Ripple tab (User 1)

1. **Add a photo** — User 1 captures or picks a photo, sets feeling + topic, taps Upload moment.
2. **Match candidates** — User 1 browses similar moments; Pass or Offer a Ripple.
3. **Ripple offered** — User 1 sees waiting chrome after offering; sound plays. Exit via X / no-path is undecided (see Open questions).

### Wave tab (User 2 for 4–5; both for 6–7)

4. **Incoming offer (Make a wave)** — User 2’s phone shows the pending pair. Push at this step clashes with today’s mutual-only push rule (Open questions).
5. **Offer a Wave / Pass** — User 2 decides on Match. X / no-path undecided.
6. **Wave formed** — On match, **both** phones must be notified and both users continue to step 7. Lands in Waves caught (definition clash with the narrow “they waved on your ripple only” rule — Open questions). Push at this step also extends today’s mutual-only push rule and needs confirming.
7. **Celebration / keep** — **Both** phones must see the splash screen. Splash timing and music undecided. Map step after keep is missing from this numbered flow.

## Explicit branches (open design decisions)

### Branch A — no photo uploaded (off step 1)

**Open decision — confirm.**

If User 1 never uploads a photo, **no ripple is created**.

Document the Ripple tab’s **empty, no-ripple state**: what the user sees before they’ve uploaded anything (compose “Send a ripple / Add a photo” card, no waiting chrome, no Match deck from this upload).

### Branch B — ripple sent but nobody waves back (after step 3)

**Open decision — confirm.**

If nobody waves on a ripple, that is acceptable. The ripple simply **stays on the Ripple tab** indefinitely. This is a **resting state**, not a failure or error.

## Wave-match splash (design requirement)

The wave-match splash (step 7) needs a **nicer, more rewarding animation** than the simple ripple-rings animation. Today `WaveCelebrationOverlay` is a deliberately understated soft bloom plus six drifting motes. Animation concepts TBD.

**Wave match requirement:** BOTH phones must be notified and BOTH users must see the splash screen (step 7). This extends the current push rule (mutual-waves only) and needs confirming against it (Open questions).

## Current animations (as of `113c76b`)

- After sending, the Ripple tab shows a **“Your Ripple is out there”** card with looping **`RippleRings`**.
- The same rings appear on Home, Waiting, and the launch splash.
- There is **no one-off send animation** at the moment of pressing send.
- A wave match plays **`WaveCelebrationOverlay`** on the wave screen.

## Open questions

1. **Photo TTL for unattached uploads: 7 days proposed, awaiting Chris’s sign-off.** Applies only to uploads not attached to any ripple or wave.
2. **Define exactly when an upload counts as “unattached”** — e.g. a draft that was never sent, or a sent-then-deleted ripple; phrased as **not attached to any ripple or wave**.
3. ~~What a ripple shows after its photo is gone~~ — **RESOLVED** by Retention rule: a ripple’s photo is never removed (except Override paths).
4. ~~Does a Wave keep its two photos after 7 days~~ — **RESOLVED:** yes, they stay (a Wave’s photos are attached, so they are not under the unattached-upload seven-day limit).
5. **Unanswered-ripple dead end** — accepted for now that ripples persist indefinitely (Branch B).
6. **X / no-path flows** on steps 3 and 5 — what happens if the user dismisses waiting chrome or Match without Pass / Offer?
7. **Push rule clash** — today push is mutual-waves only, but this flow implies pushes at steps **4** and **6**, and requires **both phones notified** at wave match (steps 6–7). Which wins?
8. **Waves caught definition clash** — narrow product rule (only “they waved on *your* ripple”) vs steps **6–7** showing the Wave on **both** phones. Which definition is the design?
9. **Does User 2 get a wave notification after pressing wave** (step 5 → 6), in addition to User 1?
10. **Missing map step** — when (if ever) does the keepsake map appear in this numbered flow after step 7?
11. **Step 7 splash timing** — how long does celebration stay up; what dismisses it?
12. **Music / sound** at steps **3** and **7** — which clips, ducking, and can the user mute?
13. **Branch A** — confirm empty Ripple tab (no upload) is the intended no-ripple state, and list exact UI copy/chrome.
14. **Branch B** — confirm “stay on Ripple tab when nobody waves back” is a valid resting state (not an error).
15. **Wave-match splash animation** — concepts TBD to replace the understated bloom/motes.
16. **When one photo in a Wave is taken down or moderated, what does the other user see** (placeholder, or the Wave removed)?
17. **Does the Wave stay on the map** after a takedown or moderation removal?
18. **Where in the app does a user request a takedown?**
19. **Who performs moderation removals?**
