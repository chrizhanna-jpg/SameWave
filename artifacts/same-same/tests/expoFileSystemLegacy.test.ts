import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const pkgRoot = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../node_modules/expo-file-system",
);

/**
 * SDK 58: legacy methods on the root `expo-file-system` import throw at runtime in
 * release builds. Assert the published stubs match what we guard against in app code.
 */
test("root expo-file-system legacyWarnings throw on readAsStringAsync", () => {
  const warnings = readFileSync(path.join(pkgRoot, "src/legacyWarnings.ts"), "utf8");
  assert.match(warnings, /readAsStringAsync/);
  assert.match(warnings, /throw errorOnLegacyMethodUse/);
  assert.match(warnings, /expo-file-system\/legacy/);
});

test("legacy FileSystem exports EncodingType and readAsStringAsync", () => {
  const legacyFs = readFileSync(path.join(pkgRoot, "src/legacy/FileSystem.ts"), "utf8");
  assert.match(legacyFs, /readAsStringAsync/);
  const types = readFileSync(path.join(pkgRoot, "src/legacy/FileSystem.types.ts"), "utf8");
  assert.match(types, /enum EncodingType/);
  assert.match(types, /base64/);
});