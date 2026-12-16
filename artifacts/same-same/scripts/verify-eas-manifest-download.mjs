#!/usr/bin/env node
/** Fetch multipart manifest, download launch + all assets with HMAC headers, verify hashes. */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

const PROJECT = "435d5953-8fbe-48a4-9b0c-85096db24c53";

function parseExtensionsFromRaw(raw) {
  const i = raw.indexOf('name="extensions"');
  if (i < 0) throw new Error("no extensions part");
  const start = raw.indexOf("{", i);
  let depth = 0;
  for (let end = start; end < raw.length; end++) {
    if (raw[end] === "{") depth++;
    if (raw[end] === "}") {
      depth--;
      if (depth === 0) return JSON.parse(raw.slice(start, end + 1));
    }
  }
  throw new Error("could not parse extensions JSON");
}

function sha256B64Url(buf) {
  return createHash("sha256").update(buf).digest("base64url");
}

async function fetchManifest(groupId) {
  const runtime = groupId === "expo-go-check" ? "exposdk:58.0.0" : "1.3.24";
  const url = `https://u.expo.dev/${PROJECT}`;
  const headers = {
    accept: "multipart/mixed",
    "expo-protocol-version": "1",
    "expo-platform": "android",
    "expo-runtime-version": runtime,
    "expo-channel-name": groupId === "expo-go-check" ? "expo-go" : "preview",
  };
  const res = await fetch(url, { headers, redirect: "follow" });
  const raw = await res.text();
  const mStart = raw.indexOf('name="manifest"');
  const j0 = raw.indexOf("{", mStart);
  let depth = 0;
  let manifest = null;
  for (let end = j0; end < raw.length; end++) {
    if (raw[end] === "{") depth++;
    if (raw[end] === "}") {
      depth--;
      if (depth === 0) {
        manifest = JSON.parse(raw.slice(j0, end + 1));
        break;
      }
    }
  }
  const extensions = parseExtensionsFromRaw(raw);
  return { manifest, extensions, raw, httpStatus: res.status };
}

async function verifyGroup({ label, rawPath, manifestPath, skipFetch }) {
  let raw;
  let manifest;
  let extensions;
  if (skipFetch) {
    raw = readFileSync(rawPath, "utf8");
    manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
    extensions = parseExtensionsFromRaw(raw);
  } else {
    const fetched = await fetchManifest(label);
    manifest = fetched.manifest;
    extensions = fetched.extensions;
    raw = fetched.raw;
  }

  const authByKey = extensions.assetRequestHeaders ?? {};
  const items = [
    { kind: "launch", ...manifest.launchAsset },
    ...(manifest.assets ?? []).map((a) => ({ kind: "asset", ...a })),
  ];

  const results = [];
  let fail = 0;
  for (const item of items) {
    const auth = authByKey[item.key]?.authorization;
    if (!auth) {
      results.push({ key: item.key, kind: item.kind, error: "missing HMAC" });
      fail++;
      continue;
    }
    const exp = Number(auth.split(" ")[1]?.split("-")[0]);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 120_000);
    try {
      const res = await fetch(item.url, {
        headers: { authorization: auth },
        signal: controller.signal,
      });
      const buf = Buffer.from(await res.arrayBuffer());
      const got = sha256B64Url(buf);
      const ok = res.status === 200 && got === item.hash;
      if (!ok) fail++;
      results.push({
        key: item.key,
        kind: item.kind,
        status: res.status,
        bytes: buf.length,
        hashOk: got === item.hash,
        expected: item.hash,
        got,
      });
    } catch (error) {
      fail++;
      results.push({
        key: item.key,
        kind: item.kind,
        error: error instanceof Error ? error.message : String(error),
      });
    } finally {
      clearTimeout(timer);
    }
  }

  const launch = results.find((r) => r.kind === "launch");
  const sample = results.filter((r) => r.kind === "asset").slice(0, 3);
  console.log(`\n=== ${label} ===`);
  console.log(`runtime=${manifest.runtimeVersion} items=${items.length} failures=${fail}`);
  console.log(
    `launch: HTTP ${launch?.status ?? "?"} ${launch?.bytes ?? 0} bytes hashOk=${launch?.hashOk}`,
  );
  for (const s of sample) {
    console.log(`  asset ${s.key?.slice(0, 8)}… HTTP ${s.status} hashOk=${s.hashOk}`);
  }
  return { label, fail, launch, results, manifest };
}

const mode = process.argv[2] ?? "saved";
const outJson = "/opt/cursor/artifacts/eas-asset-verify-report.json";

if (mode === "saved") {
  const reports = [];
  for (const [short, manifestPath] of [
    ["50184c38", "/opt/cursor/artifacts/manifest-50184c38.json"],
    ["5a3fb2a2", "/opt/cursor/artifacts/manifest-5a3fb2a2.json"],
  ]) {
    reports.push(
      await verifyGroup({
        label: short,
        rawPath: `/opt/cursor/artifacts/raw-${short}.txt`,
        manifestPath,
        skipFetch: true,
      }),
    );
  }
  const b = reports[0];
  const g = reports[1];
  const onlyBroken = b.results.filter((r) => !r.hashOk && r.status);
  const onlyGood = g.results.filter((r) => !r.hashOk && r.status);
  console.log(`\nCompare: broken launch url key ${b.manifest.launchAsset.key}`);
  console.log(`Compare: good launch url key ${g.manifest.launchAsset.key}`);
  writeFileSync(outJson, JSON.stringify({ reports: reports.map((r) => ({ label: r.label, fail: r.fail, launch: r.launch })) }, null, 2));
  process.exit(b.fail + g.fail > 0 ? 1 : 0);
}