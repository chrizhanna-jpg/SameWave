#!/usr/bin/env node
/**
 * Optional smoke: sign-in token from env → tiny POST /api/photos → GET candidates.
 *
 * Usage (never point at production without intent):
 *   SAMEWAVE_API_ORIGIN=https://… \
 *   SAMEWAVE_CLERK_BEARER=… \
 *   node scripts/upload-core-loop-smoke.mjs
 *
 * For Neon branch br-ancient-pine-aqwxwgt2, set SAMEWAVE_API_ORIGIN to that branch’s API URL.
 */
const origin = (process.env.SAMEWAVE_API_ORIGIN ?? "").replace(/\/+$/, "");
const bearer = (process.env.SAMEWAVE_CLERK_BEARER ?? "").trim();

if (!origin || !bearer) {
  console.error(
    "Set SAMEWAVE_API_ORIGIN and SAMEWAVE_CLERK_BEARER (Clerk session JWT) before running.",
  );
  process.exit(1);
}

if (/samewave\.onrender\.com/i.test(origin) && !process.env.SAMEWAVE_SMOKE_ALLOW_PRODUCTION) {
  console.error(
    "Refusing production API. Use a test branch URL or set SAMEWAVE_SMOKE_ALLOW_PRODUCTION=1.",
  );
  process.exit(1);
}

/** 1×1 red JPEG */
const TINY_JPEG_B64 =
  "/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////2wBDAf//////////////////////////////////////////////////////////////////////////////////////wAARCAABAAEDAREAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAX/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCwAA//2Q==";

async function main() {
  const headers = {
    Authorization: `Bearer ${bearer}`,
    Accept: "application/json",
    "Content-Type": "application/json",
    "X-Device-Id": "smoke-upload-loop",
  };

  const uploadRes = await fetch(`${origin}/api/photos`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      imageBase64: TINY_JPEG_B64,
      mimeType: "image/jpeg",
      displayBase64: TINY_JPEG_B64,
      deckPreviewBase64: TINY_JPEG_B64,
      countryCode: "GB",
      captureCountryCode: "GB",
      captureCountrySource: "gps",
      emotion: "joy",
      musicGenre: "joy",
      theme: "nature",
    }),
  });
  const uploadJson = await uploadRes.json().catch(() => ({}));
  if (!uploadRes.ok) {
    console.error("POST /api/photos failed", uploadRes.status, uploadJson);
    process.exit(1);
  }
  const photoId = uploadJson.id;
  console.log("upload ok", photoId);

  const candRes = await fetch(
    `${origin}/api/photos/candidates?theme=nature&limit=3&voterPhotoId=${encodeURIComponent(photoId)}`,
    { headers },
  );
  const candJson = await candRes.json().catch(() => ({}));
  if (!candRes.ok) {
    console.error("GET /api/photos/candidates failed", candRes.status, candJson);
    process.exit(1);
  }
  console.log("candidates ok", Array.isArray(candJson.photos) ? candJson.photos.length : 0);

  const mineRes = await fetch(`${origin}/api/photos/mine`, { headers });
  const mineJson = await mineRes.json().catch(() => ({}));
  if (!mineRes.ok) {
    console.error("GET /api/photos/mine failed", mineRes.status, mineJson);
    process.exit(1);
  }
  const ids = Array.isArray(mineJson.photos)
    ? mineJson.photos.map((p) => p?.id).filter(Boolean)
    : [];
  console.log("past moments mine ok", ids.includes(photoId) ? "includes upload" : "missing upload");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});