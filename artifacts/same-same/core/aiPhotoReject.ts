/**
 * Reject clearly tagged AI / synthetic photos. Gallery + camera both stay
 * available. Missing Make/Model alone is never enough to reject.
 *
 * Signals (any one is enough):
 * - IPTC / C2PA digital source type trainedAlgorithmicMedia (and composites)
 * - EXIF Software / XMP CreatorTool naming a known AI generator or editor
 */
export const AI_PHOTO_REJECT_MESSAGE =
  "SameWave is for real moments only — this photo looks AI-generated. Please use a photo you took.";

/** IPTC NewsCodes / C2PA digitalSourceType values that mean synthetic media. */
const AI_DIGITAL_SOURCE_MARKERS = [
  "trainedalgorithmicmedia",
  "compositewithtrainedalgorithmicmedia",
  "compositesynthetic",
] as const;

/**
 * Known AI generators / editors that often leave Software or CreatorTool tags.
 * Matched as case-insensitive substrings against EXIF/XMP text fields.
 */
const AI_SOFTWARE_DENYLIST = [
  "midjourney",
  "dall-e",
  "dall·e",
  "dalle",
  "chatgpt",
  "openai",
  "stable diffusion",
  "stablediffusion",
  "automatic1111",
  "comfyui",
  "invokeai",
  "novelai",
  "firefly",
  "adobe firefly",
  "leonardo.ai",
  "leonardoai",
  "ideogram",
  "flux.1",
  "black forest labs",
  "runwayml",
  "runway ml",
  "luma ai",
  "lumaai",
  "generative fill",
  "generative expand",
  "dreamstudio",
  "craiyon",
  "bing image creator",
  "microsoft designer",
  "gemini image",
  "imagen ",
  "nightcafe",
  "artbreeder",
] as const;

export type AiPhotoMeta = {
  /** EXIF Software, XMP CreatorTool, or similar free-text tool name. */
  software?: string | null;
  /** Raw EXIF / XMP bag from the picker or a flattened string scan. */
  exif?: Record<string, unknown> | null;
  /** Optional pre-extracted DigitalSourceType URI or code. */
  digitalSourceType?: string | null;
  /** Optional raw file text/bytes preview for C2PA / IPTC string search. */
  rawHint?: string | null;
};

function flattenExifValues(exif: Record<string, unknown> | null | undefined): string {
  if (!exif) return "";
  const parts: string[] = [];
  const walk = (value: unknown, depth: number) => {
    if (depth > 4 || value == null) return;
    if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
      parts.push(String(value));
      return;
    }
    if (Array.isArray(value)) {
      for (const item of value) walk(item, depth + 1);
      return;
    }
    if (typeof value === "object") {
      for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
        parts.push(k);
        walk(v, depth + 1);
      }
    }
  };
  walk(exif, 0);
  return parts.join(" ");
}

function field(exif: Record<string, unknown> | null | undefined, ...names: string[]): string | null {
  if (!exif) return null;
  for (const name of names) {
    const value = exif[name];
    if (typeof value === "string" && value.trim()) return value.trim();
    if (typeof value === "number") return String(value);
  }
  // Nested SoftWare / Image blocks some pickers use.
  for (const key of Object.keys(exif)) {
    if (!names.some((n) => key.toLowerCase() === n.toLowerCase())) continue;
    const value = exif[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return null;
}

export function softwareFromExif(exif: Record<string, unknown> | null | undefined): string | null {
  return field(
    exif,
    "Software",
    "software",
    "CreatorTool",
    "Creator Tool",
    "{Exif}/Software",
    "Image SoftWare",
  );
}

export function digitalSourceTypeFromExif(
  exif: Record<string, unknown> | null | undefined,
): string | null {
  return field(
    exif,
    "DigitalSourceType",
    "digitalSourceType",
    "Iptc4xmpExt:DigitalSourceType",
    "Digital Source Type",
  );
}

export function isAiSoftwareTag(software: string | null | undefined): boolean {
  if (!software) return false;
  const hay = software.toLowerCase();
  return AI_SOFTWARE_DENYLIST.some((needle) => hay.includes(needle));
}

export function isAiDigitalSourceType(value: string | null | undefined): boolean {
  if (!value) return false;
  const hay = value.toLowerCase().replace(/[\s_-]+/g, "");
  return AI_DIGITAL_SOURCE_MARKERS.some((marker) => hay.includes(marker));
}

/** True when metadata clearly marks the asset as AI / synthetic. */
export function shouldRejectAiPhoto(meta: AiPhotoMeta): boolean {
  const software = meta.software ?? softwareFromExif(meta.exif ?? null);
  if (isAiSoftwareTag(software)) return true;

  const dst = meta.digitalSourceType ?? digitalSourceTypeFromExif(meta.exif ?? null);
  if (isAiDigitalSourceType(dst)) return true;

  const blob = [
    software ?? "",
    dst ?? "",
    flattenExifValues(meta.exif ?? null),
    meta.rawHint ?? "",
  ]
    .join(" ")
    .toLowerCase()
    .replace(/[\s_-]+/g, "");

  if (AI_DIGITAL_SOURCE_MARKERS.some((marker) => blob.includes(marker))) return true;
  // Denylist against the flattened bag (covers CreatorTool buried in XMP).
  if (AI_SOFTWARE_DENYLIST.some((needle) => blob.includes(needle.replace(/\s+/g, "")))) {
    return true;
  }
  return false;
}

export class AiPhotoRejectedError extends Error {
  constructor(message = AI_PHOTO_REJECT_MESSAGE) {
    super(message);
    this.name = "AiPhotoRejectedError";
  }
}

export function isAiPhotoRejectedError(error: unknown): error is AiPhotoRejectedError {
  return (
    error instanceof AiPhotoRejectedError ||
    (error instanceof Error && error.name === "AiPhotoRejectedError")
  );
}
