/**
 * Client-side Ripple upload preparation — runs before POST /api/photos.
 * Throws {@link RippleUploadPrepError} with a user-facing message and a diag step.
 */
import type { ChosenPhoto, EncodedPhoto } from "@/device/photos";
import { logSwDiagUploadPrepFail } from "@/core/swDiag";
import {
  PHOTO_GPS_REQUIRED_MESSAGE,
  requireGpsCaptureCountry,
} from "@/core/captureCountry";
import { emotionFor } from "@/data/emotions";
import {
  isTopicSuggestion,
  topicFor,
  topicSuggestionLabel,
  encodeTopicSuggestion,
} from "@/data/topics";
import type { RippleUpload } from "@/backend/types";

export type RippleUploadPrepInput = {
  photo: ChosenPhoto;
  emotion: string | null;
  topic: string | null;
  song: string | null;
  recording: { uri: string; mime: string } | null;
  countryCode: string | null;
  locateCountryCode: () => Promise<string | null>;
  /** Test seam — defaults to {@link encodeForUpload}. */
  encodePhoto?: (uri: string) => Promise<EncodedPhoto>;
  /** Test seam — defaults to {@link keepRipplePhoto}. */
  keepLocalPhoto?: (encoded: EncodedPhoto) => Promise<string | null>;
};

export type PreparedRippleUpload = {
  upload: Omit<RippleUpload, "localUri"> & { localUri: string };
  emotionId: string;
  officialTopicId: string | null;
  suggestionLabel: string | null;
};

export class RippleUploadPrepError extends Error {
  readonly step: string;

  constructor(step: string, message: string, diagDetail?: string) {
    super(message);
    this.name = "RippleUploadPrepError";
    this.step = step;
    logSwDiagUploadPrepFail(step, diagDetail ?? message);
  }
}

export function isRippleUploadPrepError(error: unknown): error is RippleUploadPrepError {
  return error instanceof RippleUploadPrepError;
}

function fail(step: string, message: string, diagDetail?: string): never {
  throw new RippleUploadPrepError(step, message, diagDetail);
}

const CHOOSE_FEELING_TOPIC =
  "Choose a Feeling and a Topic from the list before uploading.";

const ENCODE_FAILED_COPY =
  "That photo could not be prepared for upload. Retake or choose another, then try again.";

export async function prepareRippleUpload(
  input: RippleUploadPrepInput,
): Promise<PreparedRippleUpload> {
  const emotion = emotionFor(input.emotion)?.id ?? null;
  const officialTopic = topicFor(input.topic)?.id ?? null;
  const suggestionLabel = isTopicSuggestion(input.topic)
    ? topicSuggestionLabel(input.topic)
    : null;
  if (!emotion || (!officialTopic && !suggestionLabel)) {
    fail("validate_meta", CHOOSE_FEELING_TOPIC);
  }

  let encoded: EncodedPhoto;
  try {
    const encodePhoto =
      input.encodePhoto ??
      (await import("@/device/photos")).encodeForUpload;
    encoded = await encodePhoto(input.photo.uri);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    fail("encode_photo", ENCODE_FAILED_COPY, detail);
  }

  let locatedCountryCode: string | null;
  try {
    locatedCountryCode = await input.locateCountryCode();
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    fail("locate_country", PHOTO_GPS_REQUIRED_MESSAGE);
    void detail;
  }

  let captureCountryCode: string;
  let captureCountrySource: "gps" | "photo";
  try {
    ({ captureCountryCode, captureCountrySource } = requireGpsCaptureCountry({
      photoSource: input.photo.source,
      hasCoords: Boolean(input.photo.coords),
      locatedCountryCode,
    }));
  } catch {
    fail("require_gps", PHOTO_GPS_REQUIRED_MESSAGE);
  }

  let recording: { base64: string; mime: string } | null = null;
  if (input.recording) {
    try {
      const { readFileBase64 } = await import("@/device/photos");
      const base64 = await readFileBase64(input.recording.uri);
      recording = { base64, mime: input.recording.mime ?? "audio/mp4" };
    } catch {
      // Optional clip — drop and continue.
      recording = null;
    }
  }

  const keepLocal =
    input.keepLocalPhoto ??
    (await import("@/device/photos")).keepRipplePhoto;
  const localUri = (await keepLocal(encoded).catch(() => null)) ?? input.photo.uri;

  return {
    upload: {
      displayBase64: encoded.displayBase64,
      previewBase64: encoded.previewBase64,
      countryCode: input.countryCode,
      captureCountryCode,
      captureCountrySource,
      capturedAt: input.photo.takenAt,
      emotion,
      song: input.song,
      topic: officialTopic,
      topicSuggestion: suggestionLabel,
      recording,
      localUri,
    },
    emotionId: emotion,
    officialTopicId: officialTopic,
    suggestionLabel,
  };
}

/** Local topic id stored on the device after upload. */
export function localTopicIdAfterUpload(
  officialTopicId: string | null,
  suggestionLabel: string | null,
): string | null {
  return officialTopicId ?? (suggestionLabel ? encodeTopicSuggestion(suggestionLabel) : null);
}

export async function removePrepLocalCopy(localUri: string | null): Promise<void> {
  const { removeRipplePhoto } = await import("@/device/photos");
  await removeRipplePhoto(localUri);
}