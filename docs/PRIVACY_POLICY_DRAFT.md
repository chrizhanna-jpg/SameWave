# Privacy Policy — DRAFT for Chris review

**Status:** DRAFT only. Do **not** replace the live privacy page until Chris approves.  
**Product name:** SameWave (the “App”)  
**Contact:** [samewaveripple@gmail.com](mailto:samewaveripple@gmail.com)  
**Draft date:** 28 November 2026 (UK)

---

## Summary

SameWave lets people share **real photos of real moments** and find others living on the same planet. We collect only what the App needs to match moments, show Waves, and keep your account working. We do not sell your data and we do not use third-party advertising or tracking SDKs.

---

## Who this policy covers

This policy applies to the SameWave mobile app and the SameWave API that powers it. Related public pages (privacy, terms, data deletion) are hosted with our API for store and web access.

---

## Account and sign-in (Clerk)

SameWave uses **Clerk** for sign-in (for example email code or Google, where enabled).

- Clerk processes the identifiers you use to sign in (such as email address or Google account details) according to Clerk’s own privacy policy.
- After you sign in, we store a link between your Clerk user id and your SameWave account so the App can load your photos, Waves, and settings.
- We do **not** use your sign-in identity as a public profile name in the App. Other people see your shared photos and related moment details (such as country of capture), not your email.

---

## What we collect

### Photos you upload

Only photos **you choose to share** are sent to our servers. Photos power Ripples, Match, and Waves. You should only upload photos you are comfortable sharing with other SameWave users.

**Real moments only.** SameWave is for real photographs of life — **not AI-generated images**. AI photos are not allowed.

### Where the photo was taken (country only)

To show meaningful coincidences (for example country names on a wave-match splash), every photo must have a known capture location.

- For an **in-app camera** shot, the App may ask for location permission, read a coarse device position, and reverse-geocode it to a **country**.
- For a **library** photo, the App may read GPS metadata in the file and reverse-geocode it to a **country**.

We store the resulting **country code** (and how it was obtained: device GPS or photo metadata). We do **not** store latitude/longitude coordinates for your uploads.

Your **home / profile country** (chosen in the App) is separate from capture country and is not used as a substitute when capture location is missing.

### Optional audio

If the “record a sound” feature is enabled for your build, you may optionally attach a short sound (about **10 seconds** or less) to a photo. Nothing is recorded unless you start recording. The clip is stored with the photo so others can hear it when they see that moment. It is removed when the photo is deleted or when your account is deleted.

### Matching metadata

We may store feeling, topic/theme, song/vibe choice, and labels derived from the photo to help matching. Interactions such as Ripple offers, passes, and Waves are stored so the App can show your inbox and history.

### Push notification tokens

If you allow notifications, we store a device push token so we can send alerts (for example when a Ripple arrives or a Wave is caught). You can turn notifications off in the App or in system settings; we then stop using that token for pushes.

### Technical data

We use HTTPS. We may keep limited operational logs needed to run and secure the service. We do not use third-party advertising SDKs.

---

## What we do **not** collect (for location)

We do **not** store precise map coordinates for your photos. Location access is used only to derive a **country** for capture, when required for the App to work.

---

## How we use information

- To host your photos and optional audio and show them to other SameWave users for matching.
- To form Ripples and Waves and show related coincidences (including capture-country names).
- To send optional push notifications you have allowed.
- To enforce product rules (including real photos only and location-required uploads) and to handle abuse reports.
- To delete data when you ask, when retention expires, or when you delete your account.

---

## Who can see your content

Other SameWave users can see photos (and optional audio) you share in Match / Waves, along with related moment details such as capture country. They do not see your email or Clerk account id through the App UI.

---

## How long we keep photos

- Photos that are **not** attached to a Ripple or a Wave are automatically removed after **seven (7) days**.
- Photos that are part of a **Ripple** or a **Wave** are kept until you delete them, you delete your account, or we remove them for moderation or legal reasons.
- You can delete individual Ripples/photos from Account history in the App.

---

## Deleting your data

### In the App

- **Delete a photo / Ripple** from Account history.
- **Delete account** (Account → Delete account): permanently removes your SameWave account data we hold for matching — including your photos, Ripples/Waves (echoes) involving your account, and push tokens — and deletes your Clerk sign-in user via our servers, then signs you out. This cannot be undone.

### On the web

- Our public **data deletion** page explains how to request deletion (including by email). That page remains available for store requirements and anyone who prefers not to use the in-app button.
- Email: [samewaveripple@gmail.com](mailto:samewaveripple@gmail.com) with subject `SameWave data deletion request`.

---

## Children

SameWave is not intended for children under 13 (or the minimum age required in your country, whichever is higher). We do not knowingly collect data from children. If you believe a child has used the App, contact us and we will delete related data.

---

## Security

Photos, audio, and account data are transmitted over HTTPS and stored on managed cloud infrastructure. No system is perfectly secure — do not upload anything you would not want a stranger to see.

---

## Third parties

- **Clerk** — authentication / sign-in.
- Cloud hosting and storage providers that process data on our behalf to run the App (for example application hosting and object storage for photo files).

We do not sell your personal information.

---

## Changes

If we change this policy in a material way, we will update the date at the top and, where appropriate, show a notice in the App.

---

## Contact

Questions, privacy requests, or deletion requests: **[samewaveripple@gmail.com](mailto:samewaveripple@gmail.com)**

---

## Review checklist for Chris

- [ ] Product name SameWave (not legacy “Echo”) throughout once published
- [ ] Clerk sign-in description accurate for the methods you enable in production
- [ ] GPS → country only (no coordinates stored) — confirmed
- [ ] Optional audio — confirmed
- [ ] Push tokens — confirmed
- [ ] In-app Delete account + web data-deletion page — confirmed
- [ ] 7-day cleanup for photos not in a Ripple or Wave — confirmed
- [ ] No AI images / real moments only — confirmed
- [ ] Contact samewaveripple@gmail.com — confirmed
- [ ] Approve before replacing the live HTML privacy page
