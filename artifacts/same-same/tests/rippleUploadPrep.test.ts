import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { createHttpBackend } from "../backend/http";
import {
  isRippleUploadPrepError,
  prepareRippleUpload,
  RippleUploadPrepError,
} from "../core/rippleUploadPrep";
import { PHOTO_GPS_REQUIRED_MESSAGE } from "../core/captureCountry";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

const photo = {
  uri: "file:///cache/camera/shot.jpg",
  takenAt: "2026-12-14T22:02:00.000Z",
  coords: null,
  source: "camera" as const,
};

test("prepareRippleUpload reaches POST body shape when encode and GPS succeed", async () => {
  const prepared = await prepareRippleUpload({
    photo,
    emotion: "celebrating",
    topic: "christmas_holidays",
    song: "joy",
    recording: null,
    countryCode: "GB",
    locateCountryCode: async () => "GB",
    encodePhoto: async () => ({ displayBase64: "DISP", previewBase64: "PREV" }),
    keepLocalPhoto: async () => "file:///local/ripple.jpg",
  });
  assert.equal(prepared.emotionId, "celebrating");
  assert.equal(prepared.officialTopicId, "christmas_holidays");
  assert.equal(prepared.upload.captureCountryCode, "GB");
  assert.equal(prepared.upload.song, "joy");

  const calls: unknown[] = [];
  const backend = createHttpBackend({
    origin: "https://api.example",
    fetchImpl: (async (_url, init) => {
      calls.push(JSON.parse(String(init?.body)));
      return new Response(JSON.stringify({ id: "p1", theme: "christmas_holidays", tags: [] }), {
        status: 201,
      });
    }) as typeof fetch,
    getToken: async () => "token",
  });

  await backend.sendRipple(prepared.upload);
  assert.equal(calls.length, 1);
  const body = calls[0] as Record<string, unknown>;
  assert.equal(body.imageBase64, "DISP");
  assert.equal(body.deckPreviewBase64, "PREV");
  assert.equal(body.theme, "christmas_holidays");
});

test("encode failure surfaces RippleUploadPrepError not generic upload copy", async () => {
  await assert.rejects(
    prepareRippleUpload({
      photo,
      emotion: "joy",
      topic: "nature",
      song: "joy",
      recording: null,
      countryCode: "GB",
      locateCountryCode: async () => "GB",
      encodePhoto: async () => {
        throw new Error(
          'Method readAsStringAsync imported from "expo-file-system" is deprecated',
        );
      },
    }),
    (error: unknown) => {
      assert.ok(error instanceof RippleUploadPrepError);
      assert.equal(error.step, "encode_photo");
      assert.match(error.message, /could not be prepared/i);
      assert.ok(isRippleUploadPrepError(error));
      return true;
    },
  );
});

test("missing GPS uses require_gps step and GPS copy", async () => {
  await assert.rejects(
    prepareRippleUpload({
      photo,
      emotion: "joy",
      topic: "nature",
      song: "joy",
      recording: null,
      countryCode: "GB",
      locateCountryCode: async () => null,
      encodePhoto: async () => ({ displayBase64: "D", previewBase64: "P" }),
    }),
    (error: unknown) => {
      assert.ok(error instanceof RippleUploadPrepError);
      assert.equal(error.step, "require_gps");
      assert.equal(error.message, PHOTO_GPS_REQUIRED_MESSAGE);
      return true;
    },
  );
});

test("ComposeRipple maps RippleUploadPrepError to setProblem message", () => {
  const compose = readFileSync(path.join(root, "components/ComposeRipple.tsx"), "utf8");
  assert.match(compose, /isRippleUploadPrepError/);
  assert.match(compose, /That moment didn't upload/);
});

test("photos.ts uses legacy FileSystem and serial encode (SDK 58 release pitfalls)", () => {
  const photos = readFileSync(path.join(root, "device/photos.ts"), "utf8");
  assert.match(photos, /expo-file-system\/legacy/);
  assert.doesNotMatch(photos, /from "expo-file-system"[^/]/);
  assert.match(photos, /ensureStableUploadUri/);
  assert.doesNotMatch(photos, /Promise\.all\(\s*\[\s*resize\(uri, DISPLAY/);
  assert.match(photos, /EncodingType\.Base64/);
});

test("capture.tsx uses legacy FileSystem for size probe", () => {
  const capture = readFileSync(path.join(root, "app/capture.tsx"), "utf8");
  assert.match(capture, /expo-file-system\/legacy/);
});