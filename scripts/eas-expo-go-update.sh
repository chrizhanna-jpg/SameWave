#!/usr/bin/env bash
# Publish an EAS update loadable in stock Expo Go (SDK 58): runtime exposdk:58.0.0.
# The `preview` branch keeps appVersion 1.3.24 for installed APK / dev-client builds.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
APP="$ROOT/artifacts/same-same"
cd "$APP"
MSG="${1:-Expo Go preview $(git -C "$ROOT" rev-parse --short HEAD)}"

export EAS_EXPO_GO_UPDATE=1
export EXPO_PUBLIC_API_URL="${EXPO_PUBLIC_API_URL:-https://samewave.onrender.com}"
export EXPO_PUBLIC_DOMAIN="${EXPO_PUBLIC_DOMAIN:-samewave.onrender.com}"
export EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY="${EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY:-pk_test_a25vd2luZy1qYXdmaXNoLTQ1LmNsZXJrLmFjY291bnRzLmRldiQ}"
export EXPO_PUBLIC_CLERK_PROXY_URL="${EXPO_PUBLIC_CLERK_PROXY_URL:-none}"
export EXPO_PUBLIC_MONETIZATION_ENABLED="${EXPO_PUBLIC_MONETIZATION_ENABLED:-false}"
export EXPO_PUBLIC_STOCK_PHOTOS_ENABLED="${EXPO_PUBLIC_STOCK_PHOTOS_ENABLED:-false}"
export EXPO_PUBLIC_GIT_COMMIT="$(git -C "$ROOT" rev-parse HEAD)"

RUNTIME="$(EAS_EXPO_GO_UPDATE=1 npx --yes expo-updates runtimeversion:resolve --platform android 2>/dev/null | node -e "
let s='';process.stdin.on('data',d=>s+=d);process.stdin.on('end',()=>console.log(JSON.parse(s).runtimeVersion));")"
case "$RUNTIME" in
  exposdk:58.0.0) echo "Runtime for Expo Go: $RUNTIME" ;;
  *) echo "FAIL: expected exposdk:58.0.0, got $RUNTIME" >&2; exit 1 ;;
esac

npx --yes expo export --platform android --output-dir dist
node "$APP/scripts/android-bundle-smoke.mjs" "$APP/dist" android

PROJECT_ID="435d5953-8fbe-48a4-9b0c-85096db24c53"
STABLE_QUERY="channel-name=expo-go&runtime-version=exposdk:58.0.0"
STABLE_EXP="exp://u.expo.dev/${PROJECT_ID}?${STABLE_QUERY}"
STABLE_HTTPS="https://u.expo.dev/${PROJECT_ID}"

UPDATE_JSON="$(npx --yes eas-cli@latest update --branch expo-go --environment preview --message "$MSG" --non-interactive --json)"
GROUP_ID="$(node -e "const j=JSON.parse(process.argv[1]); const g=j[0]?.group??j.group; console.log(g??'')" "$UPDATE_JSON")"

echo ""
echo "STABLE_EXPO_GO_URL (save once — always latest on expo-go branch):"
echo "  ${STABLE_EXP}"
echo ""
echo "HTTPS manifest base (curl with expo-channel-name: expo-go, expo-runtime-version: exposdk:58.0.0):"
echo "  ${STABLE_HTTPS}"
echo ""
if [ -n "$GROUP_ID" ]; then
  echo "BACKUP_GROUP_URL (immutable snapshot):"
  echo "  exp://u.expo.dev/${PROJECT_ID}/group/${GROUP_ID}"
  echo "  group=${GROUP_ID}"
fi
echo "commit=$(git -C "$ROOT" rev-parse HEAD)"