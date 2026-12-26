import assert from "node:assert/strict";
import { test } from "node:test";

import {
  detectAudioKind,
  detectPhotoKind,
  validateAudioUploadBytes,
  validatePhotoUploadBytes,
} from "./magicBytes";

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
const WEBP = Buffer.concat([
  Buffer.from("RIFF"),
  Buffer.from([0x10, 0x00, 0x00, 0x00]),
  Buffer.from("WEBP"),
  Buffer.from("VP8 "),
]);
const HEIC = Buffer.concat([
  Buffer.from([0x00, 0x00, 0x00, 0x18]),
  Buffer.from("ftyp"),
  Buffer.from("heic"),
  Buffer.from([0x00, 0x00, 0x00, 0x00]),
]);
const HTML = Buffer.from("<!doctype html><html><body>not a photo</body></html>");
const EXE = Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00]);
const M4A = Buffer.concat([
  Buffer.from([0x00, 0x00, 0x00, 0x18]),
  Buffer.from("ftyp"),
  Buffer.from("M4A "),
  Buffer.from([0x00, 0x00, 0x00, 0x00]),
]);
const WEBM = Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x01, 0x00, 0x00, 0x00]);
const WAV = Buffer.concat([
  Buffer.from("RIFF"),
  Buffer.from([0x10, 0x00, 0x00, 0x00]),
  Buffer.from("WAVE"),
]);
const OGG = Buffer.from("OggS\x00\x02");
const MP3 = Buffer.from("ID3\x03\x00\x00\x00");

test("detects JPEG PNG WebP and HEIC magic bytes", () => {
  assert.equal(detectPhotoKind(JPEG), "jpeg");
  assert.equal(detectPhotoKind(PNG), "png");
  assert.equal(detectPhotoKind(WEBP), "webp");
  assert.equal(detectPhotoKind(HEIC), "heic");
});

test("accepts valid JPEG/PNG/WebP uploads and rejects spoofed text/HTML/EXE", () => {
  assert.equal(validatePhotoUploadBytes(JPEG.toString("base64")).ok, true);
  assert.equal(validatePhotoUploadBytes(PNG.toString("base64")).ok, true);
  assert.equal(validatePhotoUploadBytes(WEBP.toString("base64")).ok, true);
  const html = validatePhotoUploadBytes(HTML.toString("base64"));
  assert.equal(html.ok, false);
  const exe = validatePhotoUploadBytes(EXE.toString("base64"));
  assert.equal(exe.ok, false);
  const claimedJpeg = validatePhotoUploadBytes(
    `data:image/jpeg;base64,${HTML.toString("base64")}`,
  );
  assert.equal(claimedJpeg.ok, false);
});

test("detects recorded audio containers used by the app", () => {
  assert.equal(detectAudioKind(M4A), "mp4");
  assert.equal(detectAudioKind(WEBM), "webm");
  assert.equal(detectAudioKind(WAV), "wav");
  assert.equal(detectAudioKind(OGG), "ogg");
  assert.equal(detectAudioKind(MP3), "mp3");
  assert.equal(validateAudioUploadBytes(M4A.toString("base64")).ok, true);
  assert.equal(validateAudioUploadBytes(HTML.toString("base64")).ok, false);
});
