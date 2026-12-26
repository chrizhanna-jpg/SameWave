/**
 * Magic-byte checks for POST /api/photos uploads.
 * Client mimeType is advisory; decoded bytes must look like a supported image.
 */

const JPEG = Buffer.from([0xff, 0xd8, 0xff]);
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const GIF87 = Buffer.from("GIF87a");
const GIF89 = Buffer.from("GIF89a");
const RIFF = Buffer.from("RIFF");
const WEBP = Buffer.from("WEBP", "ascii");

export const INVALID_IMAGE_UPLOAD_ERROR =
  "Upload must be a JPEG, PNG, GIF, or WebP image (max 5 MB).";

export type DetectedImageMime =
  | "image/jpeg"
  | "image/png"
  | "image/gif"
  | "image/webp";

function startsWith(buf: Buffer, prefix: Buffer): boolean {
  if (buf.length < prefix.length) return false;
  return buf.subarray(0, prefix.length).equals(prefix);
}

/** Returns a canonical image/* mime when bytes match a known format. */
export function detectImageMimeFromBytes(buf: Buffer): DetectedImageMime | null {
  if (!buf || buf.length < 3) return null;
  if (startsWith(buf, JPEG)) return "image/jpeg";
  if (startsWith(buf, PNG)) return "image/png";
  if (startsWith(buf, GIF87) || startsWith(buf, GIF89)) return "image/gif";
  if (
    startsWith(buf, RIFF) &&
    buf.length >= 12 &&
    buf.subarray(8, 12).toString("ascii") === WEBP.toString("ascii")
  ) {
    return "image/webp";
  }
  return null;
}

export function isAllowedImageUploadBytes(buf: Buffer): boolean {
  return detectImageMimeFromBytes(buf) != null;
}