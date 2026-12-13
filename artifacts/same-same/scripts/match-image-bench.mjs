#!/usr/bin/env node
/**
 * Measures Match candidate image warm-up against production API.
 * Usage:
 *   SAMEWAVE_BEARER_TOKEN='ey…' node scripts/match-image-bench.mjs
 *
 * Without a token, prints what was skipped and still times public deck-preview fetches.
 */
import { performance } from "node:perf_hooks";

const ORIGIN = (
  process.env.EXPO_PUBLIC_API_URL ?? "https://samewave.onrender.com"
).replace(/\/+$/, "");
const TOKEN = process.env.SAMEWAVE_BEARER_TOKEN?.trim() ?? "";
const R2_BASE =
  "https://pub-3a1b018107ce45e59f0b7de33b8f4f04.r2.dev";

async function timed(label, fn) {
  const t0 = performance.now();
  const result = await fn();
  return { label, ms: Math.round(performance.now() - t0), result };
}

async function fetchCandidates() {
  const url = `${ORIGIN}/api/photos/candidates?limit=8&theme=`;
  const headers = {
    Accept: "application/json",
    ...(TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {}),
  };
  const res = await fetch(url, { headers, cache: "no-store" });
  if (!res.ok) {
    throw new Error(`candidates ${res.status}`);
  }
  const body = await res.json();
  return Array.isArray(body.photos) ? body.photos : [];
}

async function fetchAuthedImage(photoId) {
  const url = `${ORIGIN}/api/photos/${encodeURIComponent(photoId)}/image`;
  const res = await fetch(url, {
    headers: TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {},
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`image ${photoId} ${res.status}`);
  const buf = await res.arrayBuffer();
  return buf.byteLength;
}

async function fetchDeckPreview(photoId) {
  const url = `${R2_BASE}/photos/${photoId}/deck-preview`;
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`deck-preview ${photoId} ${res.status}`);
  return (await res.arrayBuffer()).byteLength;
}

/** Old client: ignored previewUri; uri forced null → wait for authed HD before any pixels. */
async function oldPathSwitch(photoId) {
  await fetchAuthedImage(photoId);
}

/** New client: inline previewUri is instant; HD loads in parallel (we still time HD). */
async function newPathSwitch(photo) {
  const preview = typeof photo.previewUri === "string" ? photo.previewUri : null;
  let previewMs = 0;
  if (preview?.startsWith("data:")) {
    previewMs = 0;
  } else if (photo.id) {
    const r = await timed("deck-preview", () => fetchDeckPreview(photo.id));
    previewMs = r.ms;
  }
  const hd = await timed("hd-authed", () => fetchAuthedImage(photo.id));
  return { previewMs, hdMs: hd.ms };
}

async function main() {
  const out = { origin: ORIGIN, token: Boolean(TOKEN), rows: [] };
  if (!TOKEN) {
    console.log(
      JSON.stringify(
        {
          ...out,
          skipped:
            "Set SAMEWAVE_BEARER_TOKEN to a Clerk session JWT for full cold/warm switch timings.",
        },
        null,
        2,
      ),
    );
    process.exit(0);
  }

  const candidatesT = await timed("candidates", fetchCandidates);
  out.candidatesMs = candidatesT.ms;
  const photos = candidatesT.result.slice(0, 5);
  if (photos.length < 2) {
    console.log(JSON.stringify({ ...out, error: "not enough candidates" }, null, 2));
    process.exit(1);
  }

  for (let i = 0; i < Math.min(3, photos.length - 1); i++) {
    const next = photos[i + 1];
    const coldOld = await timed(`cold-old-switch-${i}`, () => oldPathSwitch(next.id));
    const coldNew = await timed(`cold-new-switch-${i}`, () => newPathSwitch(next));
    const warmOld = await timed(`warm-old-switch-${i}`, () => oldPathSwitch(next.id));
    const warmNew = await timed(`warm-new-switch-${i}`, () => newPathSwitch(next));
    out.rows.push({
      photoId: next.id,
      hasInlinePreview: Boolean(next.previewUri?.startsWith?.("data:")),
      coldOldMs: coldOld.ms,
      coldNewMs: coldNew.ms,
      coldNewDetail: coldNew.result,
      warmOldMs: warmOld.ms,
      warmNewMs: warmNew.ms,
      warmNewDetail: warmNew.result,
    });
  }

  console.log(JSON.stringify(out, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});