#!/usr/bin/env node
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";

const PROJECT = "435d5953-8fbe-48a4-9b0c-85096db24c53";
const opts = {
  channel: process.argv[2] ?? "expo-go",
  runtime: process.argv[3] ?? "exposdk:58.0.0",
  out: process.argv[4] ?? "/opt/cursor/artifacts/live-expo-go.raw.txt",
};

const groupId = process.env.EAS_UPDATE_GROUP_ID;
const url = groupId
  ? `https://u.expo.dev/${PROJECT}/group/${groupId}`
  : `https://u.expo.dev/${PROJECT}`;
const res = await fetch(url, {
  headers: {
    accept: "multipart/mixed",
    "expo-protocol-version": "1",
    "expo-platform": "android",
    "expo-runtime-version": opts.runtime,
    ...(groupId ? {} : { "expo-channel-name": opts.channel }),
  },
});
const raw = await res.text();
writeFileSync(opts.out, raw);

function parseJsonAfter(name) {
  const i = raw.indexOf(`name="${name}"`);
  const j0 = raw.indexOf("{", i);
  let depth = 0;
  for (let end = j0; end < raw.length; end++) {
    if (raw[end] === "{") depth++;
    if (raw[end] === "}") {
      depth--;
      if (depth === 0) return JSON.parse(raw.slice(j0, end + 1));
    }
  }
  throw new Error(`parse ${name}`);
}

const manifest = parseJsonAfter("manifest");
const extensions = parseJsonAfter("extensions");
const auth = extensions.assetRequestHeaders[manifest.launchAsset.key].authorization;
const exp = Number(auth.split(" ")[1].split("-")[0]);
const now = Math.floor(Date.now() / 1000);
const r = await fetch(manifest.launchAsset.url, { headers: { authorization: auth } });
const buf = Buffer.from(await r.arrayBuffer());
const got = createHash("sha256").update(buf).digest("base64url");
console.log(JSON.stringify({
  http: res.status,
  channel: opts.channel,
  runtime: manifest.runtimeVersion,
  updateGroup: manifest.metadata?.updateGroup,
  hmacExp: new Date(exp * 1000).toISOString(),
  hmacValid: exp > now,
  launchStatus: r.status,
  launchBytes: buf.length,
  hashOk: got === manifest.launchAsset.hash,
}, null, 2));