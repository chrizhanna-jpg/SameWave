# SameWave agent notes

## Standing rules (read first)

Read **`RULES.md`** at the repository root before any change. It lists standing policies and every shipped improvement from builds 63–75. Agents also load **`.cursorrules`** and **`.cursor/rules/standing-rules.mdc`** with the same requirement.

## Must-keep mobile UI

Before changing Home, Ripple, Matching, Planet, or Account screens in `artifacts/same-same`, read **`artifacts/same-same/MUST_KEEP_UI.md`** and run `pnpm test` there (including `tests/mustKeepUi.test.ts`). Do not remove checklist items unless the user explicitly approves.

## Photo location (core product rule)

**Gallery / library picks:** location must come from **GPS embedded in the photo file (EXIF)**. **Never** fall back to the phone’s **live** GPS for a library upload. Live GPS is for **in-app camera** capture and **Planet** region only. See **`docs/PHOTO_LOCATION_POLICY.md`** and standing rule 3 in **`RULES.md`**. Regression: `artifacts/same-same/tests/libraryPhotoGpsPolicy.test.ts`.

## Expo Go previews

### Stable EAS update link (Expo Go, SDK 58)

Publish with `scripts/eas-expo-go-update.sh` (branch `expo-go`, runtime `exposdk:58.0.0`). Chris saves **one** URL; it always resolves to the newest publish on that branch (unlike immutable group links):

`exp://u.expo.dev/435d5953-8fbe-48a4-9b0c-85096db24c53?channel-name=expo-go&runtime-version=exposdk:58.0.0`

Open in **Expo Go** → **Enter URL manually**. Verify a publish with `artifacts/same-same/scripts/fetch-live-eas-manifest.mjs expo-go exposdk:58.0.0` (checks `updateGroup` + launch bundle hash).

When the user asks to see, preview, or try the app on their phone, do this and nothing ad hoc:

1. Check out the branch the user wants to see.
2. Run `artifacts/same-same/scripts/expo-go-preview.sh`. It restarts Metro and the ngrok tunnel and verifies the SDK, the bundle contents, and the public tunnel. Do not share a link unless it prints `READY`.
3. Give the user exactly the link it prints (`exp://sw6cd7preview.exp.direct`) and tell them to open the **Expo Go** app, choose **Enter URL manually**, and paste it. Never tell them to tap the SameWave app icon.
4. Tell them the preview uses the **real API** — history and Waves come from the signed-in account. Optional **sample photos** (`EXPO_PUBLIC_TEST_PHOTOS=1`) power the Account toggle for Match and always populate the Waves map with fixture paths in Expo Go preview / EAS development only — never in production or EAS preview APK exports.
5. **Sign-in in Expo Go:** prefer **email code** on the sign-in screen (already enabled in Clerk). Google OAuth in Expo Go uses an `exp://` / `exps://…/--/callback` redirect so the installed Play app does not steal `echo.samewaveripple.app://`; that Expo redirect must be allowlisted in Clerk (Native applications → Redirect URLs). Uninstalling the old Play app alone is **not** enough for Google OAuth — Expo Go still will not claim the production package scheme.
6. Before saying it works, load the same code in a browser (a second Metro with `--web --port 8082`, same API env, **no** skip-sign-in flag) and look at a screenshot. Passing curl checks is not proof of what renders.

Why each rule exists:

- The phone has the current App Store and Play Store Expo Go, which is **Expo SDK 58**. Keep `artifacts/same-same` on SDK 58, never downgrade, and never ask for an older Expo Go. The manifest must report `sdkVersion` `58.0.0`.
- Expo Go only includes that SDK's bundled native modules. Sound and recording use `expo-audio`; `expo-av` is not in SDK 58 Expo Go.
- Expo Go loads `exp://` hosts over plain HTTP, so serve on an `*.exp.direct` hostname. A trycloudflare URL will not open in Expo Go.
- Sample/mock/seed backends and Unsplash stock history were removed from production. The app always uses the HTTP API + Clerk. Dev-only fixtures live under `assets/test-photos/` and load only when `EXPO_PUBLIC_TEST_PHOTOS=1` (Expo Go preview + EAS `development`). `backend/sample.ts` remains for unit tests only and must not be imported by the app.
