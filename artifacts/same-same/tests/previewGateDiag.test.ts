import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { swDiagApiPathOnly } from "../core/swDiag";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

test("preview gate status overlay is not rendered in the app shell", () => {
  const layout = readFileSync(path.join(root, "app/_layout.tsx"), "utf8");
  assert.doesNotMatch(layout, /PreviewGateDiag/);
  assert.doesNotMatch(layout, /showPreviewDiag/);
  assert.match(layout, /SwDiagReporter/);

  const waiting = readFileSync(path.join(root, "components/Waiting.tsx"), "utf8");
  assert.doesNotMatch(waiting, /PreviewGateDiag/);
  assert.doesNotMatch(waiting, /showPreviewDiag/);
});

test("[SW-DIAG] logs on change and API paths drop query strings", () => {
  const core = readFileSync(path.join(root, "core/swDiag.ts"), "utf8");
  assert.match(core, /\[SW-DIAG\]/);
  assert.match(core, /lastLoggedLine/);
  assert.match(core, /noteSwDiagApiResult/);

  assert.equal(
    swDiagApiPathOnly("/photos/candidates?excludeIds=a,b,c"),
    "/photos/candidates",
  );

  const http = readFileSync(path.join(root, "backend/http.ts"), "utf8");
  assert.match(http, /swDiagRequestHeaders/);
  assert.match(core, /X-SameWave-Commit/);
  assert.match(core, /X-SameWave-Update/);
});

test("EAS preview scripts bake git commit but do not enable preview diag overlay", () => {
  const script = readFileSync(
    path.join(root, "../../scripts/eas-preview-update.sh"),
    "utf8",
  );
  assert.match(script, /EXPO_PUBLIC_GIT_COMMIT="\$\(git -C "\$ROOT" rev-parse HEAD\)"/);
  assert.doesNotMatch(script, /EXPO_PUBLIC_PREVIEW_DIAG/);

  const expoGo = readFileSync(path.join(root, "../../scripts/eas-expo-go-update.sh"), "utf8");
  assert.doesNotMatch(expoGo, /EXPO_PUBLIC_PREVIEW_DIAG/);
});