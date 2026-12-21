/**
 * Standing quality gate: every TextInput-bearing file must declare keyboard
 * avoidance or focus-scroll protection so fields cannot sit behind the keyboard.
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");

const PROTECTION =
  /useTypeAheadFit|keyboardDidShow|keyboardWillShow|keyboardAvoid|KeyboardAvoidingView|automaticallyAdjustKeyboardInsets|keyboardSafeTopField/;

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === "android" || name === "assets") continue;
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (name.endsWith(".tsx")) out.push(full);
  }
  return out;
}

test("every TextInput-bearing screen or component has keyboard protection", () => {
  const files = walk(root).filter((file) => {
    const rel = path.relative(root, file);
    if (rel.startsWith(`tests${path.sep}`)) return false;
    return readFileSync(file, "utf8").includes("<TextInput");
  });
  assert.ok(files.length >= 4, "expected the known TextInput surfaces");
  const missing: string[] = [];
  for (const file of files) {
    const src = readFileSync(file, "utf8");
    if (!PROTECTION.test(src)) missing.push(path.relative(root, file));
  }
  assert.deepEqual(missing, [], `TextInput without keyboard protection: ${missing.join(", ")}`);
});

test("RULES and MUST_KEEP document the keyboard focus-scroll gate", () => {
  const rules = readFileSync(path.join(root, "../../RULES.md"), "utf8");
  const must = readFileSync(path.join(root, "MUST_KEEP_UI.md"), "utf8");
  assert.match(rules, /keyboard focus-scroll|keyboard-overlap|behind the keyboard/i);
  assert.match(rules, /keyboardAvoidanceGuard\.test\.ts/);
  assert.match(must, /Build 87/);
  assert.match(must, /keyboardAvoidanceGuard\.test\.ts/);
});
