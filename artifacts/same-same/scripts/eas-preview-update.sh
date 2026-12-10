#!/usr/bin/env bash
# Publish the current JS bundle to EAS Update branch "preview" for Expo Go
# (sign in to the Expo owner account in Expo Go → Projects → SameWave).
#
#   cd artifacts/same-same && ./scripts/eas-preview-update.sh
#
# Uses the production API and EXPO_PUBLIC_DEMO_INBOX=1, matching expo-go-preview.sh.
# Requires EXPO_TOKEN in the environment (never commit tokens).
set -euo pipefail

APP_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$APP_DIR"

if [ -z "${EXPO_TOKEN:-}" ]; then
  echo "FAIL: EXPO_TOKEN is not set. Add it as the Cursor secret EXPO_TOKEN." >&2
  exit 1
fi

CLERK_KEY="$(python3 - <<'PY'
import re
m = re.search(r"EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY=(.+)", open(".env.example").read())
print(m.group(1).strip() if m else "")
PY
)"
[ -n "$CLERK_KEY" ] || { echo "FAIL: EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY missing in .env.example" >&2; exit 1; }

BRANCH="$(git rev-parse --abbrev-ref HEAD)"
COMMIT="$(git rev-parse --short HEAD)"
MESSAGE="preview ${BRANCH}@${COMMIT}"

EXPO_PUBLIC_API_URL=https://samewave.onrender.com \
EXPO_PUBLIC_HOSTED_API_URL=https://samewave.onrender.com \
EXPO_PUBLIC_DOMAIN=samewave.onrender.com \
EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY="$CLERK_KEY" \
EXPO_PUBLIC_CLERK_PROXY_URL=none \
EXPO_PUBLIC_MONETIZATION_ENABLED=false \
EXPO_PUBLIC_STOCK_PHOTOS_ENABLED=false \
EXPO_PUBLIC_DEMO_INBOX=1 \
npx eas-cli update \
  --branch preview \
  --environment preview \
  --message "$MESSAGE" \
  --non-interactive