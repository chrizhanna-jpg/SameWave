# Photo location policy (SameWave)

This is a **core product rule**, not an implementation detail. Agents and contributors must not regress it without an explicit decision recorded in `RULES.md` and matching test updates (`artifacts/same-same/tests/mustKeepUi.test.ts`, `libraryPhotoGpsPolicy.test.ts`).

## Gallery / library picks — EXIF only

When a user chooses an existing photo from the device gallery or photo library:

- **Location must come from GPS coordinates embedded in the file** (EXIF / MediaLibrary metadata on the chosen asset).
- **Never fall back to the phone’s live GPS position** at pick time, on the Ripple compose screen, or at upload time.
- If the file has no usable embedded coordinates, the app blocks upload and explains why (`LibraryPhotoNoGpsModal` when access is already fine; `GpsAccessModal` when permissions or device GPS block reading EXIF).

Screenshots, downloads, WhatsApp saves, and photos taken with the camera’s “save location” off are expected to fail until the user picks or takes a different photo.

## In-app camera capture — live GPS

When the user takes a photo with SameWave’s in-app camera:

- **Snap-first:** the shutter does not block on GPS.
- **Live device GPS** may attach via `peekWarmCoords()` on capture and **`coordsHere()` / `countryHere()`** while composing or uploading if coords are still missing — this is the **camera** path only (`draft.photo.source === "camera"` in `sendRipple`).

## Planet globe and profile

- **Live phone GPS** (foreground location permission) is also used for **Planet** map context and related **country / region** placement on the globe, separate from per-photo EXIF on gallery uploads.
- Upload privacy copy: only **country** is shown on the Planet — never exact address.

## Where this is enforced in code

| Path | Rule |
|------|------|
| `device/photos.ts` (`chooseFromLibrary`) | Resolves coords from picker EXIF / MediaLibrary only |
| `components/ComposeRipple.tsx` | `coordsHere()` warm-up runs only when `shot.source === "camera"` |
| `state/AppState.tsx` (`sendRipple`) | `countryHere()` only when `source === "camera"` and no coords; library uses `countryAt(coords)` only |
| `core/captureCountry.ts` | `requireGpsCaptureCountry` — no profile-home fallback for new uploads |

See also `RULES.md` (standing rules + Build 76/78/79/80), `AGENTS.md`, and `artifacts/same-same/MUST_KEEP_UI.md`.