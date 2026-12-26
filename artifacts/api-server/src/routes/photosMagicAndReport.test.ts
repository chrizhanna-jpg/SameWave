import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const photos = readFileSync(path.join(here, "photos.ts"), "utf8");

test("POST /photos validates magic bytes for images and optional audio", () => {
  assert.match(photos, /validatePhotoUploadBytes/);
  assert.match(photos, /validateAudioUploadBytes/);
  assert.match(photos, /PHOTO_MAGIC_REJECT_ERROR/);
  assert.match(photos, /AUDIO_MAGIC_REJECT_ERROR/);
  assert.match(photos, /originalMagic\.mimeType/);
});

test("POST /photos/:id/report records via recordPhotoReport and syncs count", () => {
  const reportAt = photos.indexOf('router.post("/photos/:id/report"');
  assert.ok(reportAt >= 0);
  const block = photos.slice(reportAt);
  assert.match(block, /recordPhotoReport/);
  assert.match(block, /reportCount: recorded\.reportCount/);
});

test("POST /photos rejects HTML claiming image/jpeg with HTTP 400", async () => {
  process.env.DATABASE_URL ??=
    "postgresql://samesame:samesame_dev@127.0.0.1:5432/samesame";
  delete process.env.RATE_LIMIT_MAX;
  const { rebuildApiRateLimitersForTests } = await import("../lib/apiRateLimit");
  rebuildApiRateLimitersForTests();
  const { default: app } = await import("../app");
  const server = createServer(app);
  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve());
  });
  const address = server.address();
  if (!address || typeof address === "string") {
    server.close();
    throw new Error("magic-byte test server did not bind");
  }
  const html = Buffer.from("<html>not a jpeg</html>").toString("base64");
  try {
    const spoofed = await fetch(`http://127.0.0.1:${address.port}/api/photos`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ imageBase64: html, mimeType: "image/jpeg" }),
    });
    assert.equal(spoofed.status, 400);
    const body = (await spoofed.json()) as { error?: string };
    assert.match(String(body.error ?? ""), /JPEG, PNG, WebP, or HEIC/);

    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]).toString("base64");
    const validShape = await fetch(`http://127.0.0.1:${address.port}/api/photos`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ imageBase64: jpeg, mimeType: "image/jpeg" }),
    });
    // Magic bytes pass; Clerk auth still required.
    assert.equal(validShape.status, 401);
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  }
});
