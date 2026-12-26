/**
 * Inspect uploaded buffers by magic bytes. Content-Type and filename are
 * never trusted on their own.
 */

export const PHOTO_MAGIC_REJECT_ERROR =
  "Upload is not a valid JPEG, PNG, WebP, or HEIC image.";
export const AUDIO_MAGIC_REJECT_ERROR =
  "Upload is not a valid M4A, MP4, WebM, WAV, OGG, or MP3 audio clip.";

export type DetectedPhotoKind = "jpeg" | "png" | "webp" | "heic";
export type DetectedAudioKind = "mp4" | "webm" | "wav" | "ogg" | "mp3";

const HEIC_BRANDS = new Set([
  "heic",
  "heix",
  "hevc",
  "hevx",
  "heim",
  "heis",
  "mif1",
  "msf1",
  "miaf",
]);

const MP4_BRANDS = new Set([
  "isom",
  "iso2",
  "iso3",
  "iso4",
  "iso5",
  "iso6",
  "mp41",
  "mp42",
  "mp71",
  "M4A ",
  "M4B ",
  "M4P ",
  "M4V ",
  "qt  ",
  "MSNV",
  "ndas",
  "ndsc",
  "ndsh",
  "ndsm",
  "ndsp",
  "ndss",
  "ndxc",
  "ndxh",
  "ndxm",
  "ndxp",
  "ndxs",
]);

function ascii(buf: Buffer, start: number, length: number): string {
  if (buf.length < start + length) return "";
  return buf.subarray(start, start + length).toString("ascii");
}

function ftypBrand(buf: Buffer): string | null {
  if (buf.length < 12) return null;
  if (ascii(buf, 4, 4) !== "ftyp") return null;
  return ascii(buf, 8, 4);
}

export function decodeUploadBase64(raw: string): Buffer | null {
  const stripped = raw.replace(/^data:[^;]+;base64,/, "").replace(/\s+/g, "");
  if (!stripped) return null;
  try {
    const buf = Buffer.from(stripped, "base64");
    return buf.length > 0 ? buf : null;
  } catch {
    return null;
  }
}

export function detectPhotoKind(buf: Buffer): DetectedPhotoKind | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return "jpeg";
  }
  if (
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return "png";
  }
  if (
    buf.length >= 12 &&
    ascii(buf, 0, 4) === "RIFF" &&
    ascii(buf, 8, 4) === "WEBP"
  ) {
    return "webp";
  }
  const brand = ftypBrand(buf);
  if (brand && HEIC_BRANDS.has(brand)) return "heic";
  return null;
}

export function mimeForPhotoKind(kind: DetectedPhotoKind): string {
  if (kind === "png") return "image/png";
  if (kind === "webp") return "image/webp";
  if (kind === "heic") return "image/heic";
  return "image/jpeg";
}

export function detectAudioKind(buf: Buffer): DetectedAudioKind | null {
  if (buf.length >= 4 && ascii(buf, 0, 4) === "OggS") return "ogg";
  if (
    buf.length >= 12 &&
    ascii(buf, 0, 4) === "RIFF" &&
    ascii(buf, 8, 4) === "WAVE"
  ) {
    return "wav";
  }
  if (
    buf.length >= 4 &&
    buf[0] === 0x1a &&
    buf[1] === 0x45 &&
    buf[2] === 0xdf &&
    buf[3] === 0xa3
  ) {
    return "webm";
  }
  const brand = ftypBrand(buf);
  if (brand && (MP4_BRANDS.has(brand) || brand.startsWith("M4A"))) return "mp4";
  if (buf.length >= 3 && ascii(buf, 0, 3) === "ID3") return "mp3";
  if (buf.length >= 2 && buf[0] === 0xff && (buf[1]! & 0xe0) === 0xe0) {
    return "mp3";
  }
  return null;
}

export function mimeForAudioKind(kind: DetectedAudioKind): string {
  if (kind === "webm") return "audio/webm";
  if (kind === "wav") return "audio/wav";
  if (kind === "ogg") return "audio/ogg";
  if (kind === "mp3") return "audio/mpeg";
  return "audio/mp4";
}

export function validatePhotoUploadBytes(
  rawBase64: string,
):
  | { ok: true; buf: Buffer; kind: DetectedPhotoKind; mimeType: string }
  | { ok: false; error: string } {
  const buf = decodeUploadBase64(rawBase64);
  if (!buf) return { ok: false, error: PHOTO_MAGIC_REJECT_ERROR };
  const kind = detectPhotoKind(buf);
  if (!kind) return { ok: false, error: PHOTO_MAGIC_REJECT_ERROR };
  return { ok: true, buf, kind, mimeType: mimeForPhotoKind(kind) };
}

export function validateAudioUploadBytes(
  rawBase64: string,
):
  | { ok: true; buf: Buffer; kind: DetectedAudioKind; mimeType: string }
  | { ok: false; error: string } {
  const buf = decodeUploadBase64(rawBase64);
  if (!buf) return { ok: false, error: AUDIO_MAGIC_REJECT_ERROR };
  const kind = detectAudioKind(buf);
  if (!kind) return { ok: false, error: AUDIO_MAGIC_REJECT_ERROR };
  return { ok: true, buf, kind, mimeType: mimeForAudioKind(kind) };
}
