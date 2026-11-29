/**
 * Server-side AI / synthetic photo gate. Complements the client check in
 * artifacts/same-same/core/aiPhotoReject.ts. Scans upload bytes / ASCII for
 * IPTC DigitalSourceType markers and known AI Software tags.
 * Missing Make/Model alone never rejects.
 */
export const AI_PHOTO_REJECT_ERROR =
  "SameWave is for real moments only — this photo looks AI-generated. Please use a photo you took.";

const AI_DIGITAL_SOURCE_MARKERS = [
  "trainedalgorithmicmedia",
  "compositewithtrainedalgorithmicmedia",
  "compositesynthetic",
] as const;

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

/** Scan ASCII-ish text (decoded JPEG bytes or EXIF dump) for AI markers. */
export function shouldRejectAiPhotoBytes(input: string | Buffer): boolean {
  const raw =
    typeof input === "string"
      ? input
      : input.toString("latin1");
  // Keep size bounded — markers sit in headers / APP segments, not deep pixels.
  const sample = raw.length > 512_000 ? raw.slice(0, 512_000) : raw;
  const compact = sample.toLowerCase().replace(/[\s_-]+/g, "");
  if (AI_DIGITAL_SOURCE_MARKERS.some((m) => compact.includes(m))) return true;
  const lower = sample.toLowerCase();
  if (AI_SOFTWARE_DENYLIST.some((needle) => lower.includes(needle))) return true;
  return false;
}
