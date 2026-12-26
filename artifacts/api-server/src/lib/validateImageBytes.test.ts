import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  detectImageMimeFromBytes,
  isAllowedImageUploadBytes,
} from "./validateImageBytes";

describe("validateImageBytes", () => {
  it("accepts common image magic bytes", () => {
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
    assert.equal(detectImageMimeFromBytes(jpeg), "image/jpeg");
    assert.equal(isAllowedImageUploadBytes(jpeg), true);

    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
    assert.equal(detectImageMimeFromBytes(png), "image/png");

    const gif = Buffer.from("GIF89a\x00\x00\x00");
    assert.equal(detectImageMimeFromBytes(gif), "image/gif");

    const webp = Buffer.concat([
      Buffer.from("RIFF\x00\x00\x00\x00WEBP", "ascii"),
    ]);
    assert.equal(detectImageMimeFromBytes(webp), "image/webp");
  });

  it("rejects non-image bytes", () => {
    const text = Buffer.from("not an image");
    assert.equal(detectImageMimeFromBytes(text), null);
    assert.equal(isAllowedImageUploadBytes(text), false);
  });
});