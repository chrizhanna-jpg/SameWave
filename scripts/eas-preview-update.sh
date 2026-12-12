#!/usr/bin/env bash
# Publish an EAS update on the preview branch (runtime = app version in app.json).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
APP="$ROOT/artifacts/same-same"
cd "$APP"
MSG="${1:-Preview update $(git -C "$ROOT" rev-parse --short HEAD)}"
pnpm exec eas update --branch preview --message "$MSG" --non-interactive