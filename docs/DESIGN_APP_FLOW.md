# SameWave app flow (ripple to wave)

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

## 2. Retention rules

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

Payloads below are **proposals**, not shipping contracts.

| Notification | Trigger | Recipient | Payload (proposed) |
| --- | --- | --- | --- |
| **Ripple notification** | User 1 sends a ripple (step 3) | User 2 | Title/body text like “Someone sent you a ripple”; ripple id; deep link to the step 5 two-photo card. Whether to include a photo thumbnail is TBD. |
| **Wave-match notification** | User 2 presses wave (step 5) | BOTH User 1 and User 2 | Title/body text like “It’s a wave!”; wave id; references to both photos; deep link to the step 7 splash. |

## 5. Open questions

1. **Seven-day duration** for unattached uploads — proposed, pending sign-off.
2. **What the other person sees** in a wave when one photo is removed.
3. **Whether the wave stays on the map** after a takedown.
4. **Where a user requests a takedown**, and **who performs moderation removals**.
5. **When an upload counts as “not attached”** — e.g. a draft that was never sent.
6. **Push-rule clash** — today push is mutual-waves only and Android only, and the app sends **no ripple push**. The flow wants a ripple push at step 3→4 and a wave-match push to both phones at step 5→6/7.
7. **Does User 2 also get the wave-match notification** after pressing wave themselves, given they see the step 7 splash immediately?
8. **Waves caught definition clash** — the narrow rule (only waves on *my* ripples) vs steps 6–7 shown on both phones.
9. **Step 7 splash timing** — immediate, or on every app start.
10. **Missing map step** from the spoken flow.
11. **Music** at steps 3 and 7.
12. **Coincidences** — what each “same” compares (ripple sent times? signup? birth date?). Birth date and precise location may not be stored today, so adding them would need new data and Chris’s approval for any new DB column. Privacy of showing location.

### Resolved (short notes)

- **✕ paths on steps 3 and 5** — step 3 ✕ → next suggested photo, nothing deleted; step 5 ✕ → next pending ripple notification, else close the two-photo screen.
- **Wave photos are kept** — photos attached to a ripple or wave are never deleted (except owner takedown / moderation).
