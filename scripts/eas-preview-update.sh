#!/usr/bin/env bash
# Publish an EAS update on the preview branch (runtime = app version in app.json).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
APP="$ROOT/artifacts/same-same"
cd "$APP"
MSG="${1:-Preview update $(git -C "$ROOT" rev-parse --short HEAD)}"
npx --yes eas-cli@latest update --branch preview --environment preview --message "$MSG" --non-interactive