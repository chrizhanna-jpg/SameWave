#!/usr/bin/env bash
# Publish an EAS update on the preview branch (runtime = app version in app.json).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
APP="$ROOT/artifacts/same-same"
cd "$APP"
MSG="${1:-Preview update $(git -C "$ROOT" rev-parse --short HEAD)}"

# EAS "preview" environment may have no variables configured; inline the same
# EXPO_PUBLIC_* values as eas.json `build.preview.env` so updates match APKs.
export EXPO_PUBLIC_API_URL="${EXPO_PUBLIC_API_URL:-https://samewave.onrender.com}"
export EXPO_PUBLIC_DOMAIN="${EXPO_PUBLIC_DOMAIN:-samewave.onrender.com}"
export EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY="${EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY:-pk_test_a25vd2luZy1qYXdmaXNoLTQ1LmNsZXJrLmFjY291bnRzLmRldiQ}"
export EXPO_PUBLIC_CLERK_PROXY_URL="${EXPO_PUBLIC_CLERK_PROXY_URL:-none}"
export EXPO_PUBLIC_MONETIZATION_ENABLED="${EXPO_PUBLIC_MONETIZATION_ENABLED:-false}"
export EXPO_PUBLIC_STOCK_PHOTOS_ENABLED="${EXPO_PUBLIC_STOCK_PHOTOS_ENABLED:-false}"
export EXPO_PUBLIC_PREVIEW_DIAG="${EXPO_PUBLIC_PREVIEW_DIAG:-1}"
export EXPO_PUBLIC_GIT_COMMIT="${EXPO_PUBLIC_GIT_COMMIT:-$(git -C "$ROOT" rev-parse HEAD)}"

npx --yes expo export --platform android --output-dir dist
node "$APP/scripts/android-bundle-smoke.mjs" "$APP/dist" android

npx --yes eas-cli@latest update --branch preview --environment preview --message "$MSG" --non-interactive