import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

test("preview diag is env-gated and EAS script sets EXPO_PUBLIC_PREVIEW_DIAG", () => {
  const core = readFileSync(path.join(root, "core/previewBuild.ts"), "utf8");
  assert.match(core, /EXPO_PUBLIC_PREVIEW_DIAG/);

  const layout = readFileSync(path.join(root, "app/_layout.tsx"), "utf8");
  assert.match(layout, /GateStuckOverlay/);
  assert.match(layout, /showPreviewDiag=\{previewDiagEnabled\(\)\}/);

  const script = readFileSync(
    path.join(root, "../../scripts/eas-preview-update.sh"),
    "utf8",
  );
  assert.match(script, /EXPO_PUBLIC_PREVIEW_DIAG/);
  assert.match(script, /EXPO_PUBLIC_GIT_COMMIT/);
});