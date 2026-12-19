#!/usr/bin/env node
/** HEAD/GET every launch + asset URL from a saved EAS manifest JSON; report status and sizes. */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { basename } from "node:path";

const manifestPath = process.argv[2];
if (!manifestPath) {
  console.error("usage: node probe-eas-manifest-assets.mjs <manifest-parsed.json>");
  process.exit(1);
}

const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
const projectId = "435d5953-8fbe-48a4-9b0c-85096db24c53";

const items = [
  { label: "launch", hash: manifest.launchAsset?.hash, url: manifest.launchAsset?.url },
  ...(manifest.assets ?? []).map((a, i) => ({
    label: `asset[${i}]`,
    hash: a.hash,
    url: a.url,
    ext: a.fileExtension,
  })),
];

async function probe(url, headers, method = "HEAD") {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 45_000);
  try {
    const res = await fetch(url, { method, headers, signal: controller.signal });
    const len = res.headers.get("content-length");
    return { status: res.status, length: len ? Number(len) : null };
  } catch (error) {
    return { status: 0, error: error instanceof Error ? error.message : String(error) };
  } finally {
    clearTimeout(timer);
  }
}

async function getBytes(url, headers) {
  const res = await fetch(url, { headers });
  if (!res.ok) return { status: res.status, body: null };
  const buf = Buffer.from(await res.arrayBuffer());
  return { status: res.status, body: buf };
}

const headerSets = [
  { name: "none", headers: {} },
  {
    name: "expo-platform",
    headers: { "expo-platform": "android", Accept: "*/*" },
  },
];

console.log(`manifest ${basename(manifestPath)} runtime=${manifest.runtimeVersion} assets=${items.length - 1}`);

let failNoAuth = 0;
let okGetLaunch = null;

for (const { name, headers } of headerSets) {
  let bad = 0;
  for (const item of items.slice(0, 8)) {
    if (!item.url) continue;
    const r = await probe(item.url, headers);
    if (r.status < 200 || r.status >= 400) bad += 1;
    if (item.label === "launch") {
      console.log(`  [${name}] ${item.label} HTTP ${r.status} len=${r.length ?? "?"}`);
    }
  }
  if (name === "none") failNoAuth = bad;
}

// Full GET launch bundle with expo-platform (still expect 403 without expo auth)
const launch = items[0];
for (const { name, headers } of headerSets) {
  const r = await getBytes(launch.url, headers);
  console.log(`  GET launch [${name}] HTTP ${r.status} bytes=${r.body?.length ?? 0}`);
  if (r.body && r.body.length > 1000 && name === "expo-platform") {
    const b64 = createHash("sha256").update(r.body).digest("base64url");
    console.log(`    sha256 b64url (first check): ${b64.slice(0, 20)}… expected ${launch.hash?.slice(0, 20)}…`);
    okGetLaunch = r.status;
  }
}

console.log(`summary: HEAD failures without auth (first 8): ${failNoAuth}/8 (403 expected for eascdn)`);
console.log(
  "Note: Expo Go attaches an Updates authorization token at runtime; anonymous GET often returns 403 even when the phone can load.",
);