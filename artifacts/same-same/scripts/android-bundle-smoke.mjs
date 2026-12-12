#!/usr/bin/env node
/**
 * Smoke-check an `expo export` Android Hermes bundle before publishing EAS preview.
 * Validates bytecode, baked env strings, and preview gate markers.
 */
import { execSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const appRoot = path.join(here, "..");
const dist = process.argv[2] ?? path.join(appRoot, "dist");
const platform = process.argv[3] ?? "android";
const jsDir = path.join(dist, "_expo/static/js", platform);
const hbcName = readdirSync(jsDir).find((f) => f.endsWith(".hbc"));
if (!hbcName) {
  console.error("android-bundle-smoke: no .hbc in", jsDir);
  process.exit(1);
}
const hbcPath = path.join(jsDir, hbcName);
const buf = readFileSync(hbcPath);
if (buf.length < 2_000_000) {
  console.error("android-bundle-smoke: bundle too small", buf.length, hbcPath);
  process.exit(1);
}

const workspaceRoot = path.join(appRoot, "../..");
const hermescCandidates = [
  path.join(
    workspaceRoot,
    "node_modules/.pnpm/hermes-compiler@260318099.0.4/node_modules/hermes-compiler/hermesc/linux64-bin/hermesc",
  ),
];
const hermesc = hermescCandidates.find(existsSync);
if (!hermesc) {
  console.error("android-bundle-smoke: hermesc not found");
  process.exit(1);
}

try {
  const dump = execSync(
    `"${hermesc}" -dump-bytecode "${hbcPath}" 2>&1 | head -n 40`,
    { encoding: "utf8", maxBuffer: 256 * 1024, shell: true },
  );
  const match = dump.match(/Function count:\s*(\d+)/);
  const fnCount = match ? Number(match[1]) : 0;
  if (!Number.isFinite(fnCount) || fnCount < 1000) {
    console.error("android-bundle-smoke: suspicious function count", fnCount);
    process.exit(1);
  }
} catch (error) {
  console.error("android-bundle-smoke: hermesc rejected bundle", error?.message ?? error);
  process.exit(1);
}

const text = buf.toString("latin1");
const required = [
  "samewave.onrender.com",
  "pk_test_a25vd2luZy",
  "GateStuckOverlay",
  "Go to sign in",
  "GateStuck",
  "no-store",
];
const forbidden = ["127.0.0.1:8081"];
let ok = true;
for (const needle of required) {
  const found = text.includes(needle);
  console.log(`need ${needle}: ${found}`);
  if (!found) ok = false;
}
for (const needle of forbidden) {
  const found = text.includes(needle);
  console.log(`forbid ${needle}: ${found}`);
  if (found) ok = false;
}

if (!ok) {
  console.error("android-bundle-smoke: FAILED string checks");
  process.exit(1);
}

console.log("android-bundle-smoke: OK", hbcName, `${buf.length} bytes`);