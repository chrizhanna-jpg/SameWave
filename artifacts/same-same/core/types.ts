/**
 * Shapes shared by the core logic, the backend and the screens.
 * Nothing in core/ imports React, React Native or Expo.
 */
import type { CaptureCountrySource } from "./captureCountry";

export type { CaptureCountrySource };

/** One photo in a Wave. */
export interface WaveSide {
  photoId: string;
  /** Something an image view can show, or null while it is still loading. */
  uri: string | null;
  countryCode: string | null;
  /**
   * Where the photo was taken (`photos.captureCountryCode`), when known.
   * Wave-match splash uses this only — never the home/profile country.
   * Null when capture was never resolved (open design: hide vs nothing).
   */
  captureCountryCode?: string | null;
  /**
   * How the country was chosen (gps / photo / fallback).
   * Server null/missing → clients treat as fallback (approximate).
   */
  countrySource?: CaptureCountrySource | null;
  /** When the photo was taken, falling back to when it was sent. ISO string. */
  takenAt: string | null;
  /** Capture instant when the server knows it — absent when only upload time exists. */
  capturedAt?: string | null;
  /** Optional precise map position (sample fixtures / GPS). Ignored when source is fallback. */
  lat?: number | null;
  lng?: number | null;
  /** Topic / theme id from the server when present. */
  theme?: string | null;
  /** Feeling id from the server when present — never the music vibe. */
  emotion?: string | null;
}

/** Two photos that found each other. */
export interface Wave {
  id: string;
  /** When the match became mutual. ISO string. */
  formedAt: string | null;
  mine: WaveSide;
  theirs: WaveSide;
  /**
   * From `/echoes/mine`: true when your same-vote came first; false when theirs
   * did; null when either vote timestamp is missing.
   */
  startedByMe?: boolean | null;
  /**
   * From `/echoes/mine`: true when you offered the first same-vote on this pair.
   * Used when `startedByMe` is null (legacy rows / denormalized user columns).
   */
  youSentFirst?: boolean;
}

/** A photo the user has sent. Kept on the device as the account's history. */
export interface Ripple {
  photoId: string;
  sentAt: string;
  /** Local copy of the photo, when one exists on this device. */
  localUri: string | null;
  countryCode: string | null;
  /** Provenance for countryCode: gps | photo | fallback. */
  captureCountrySource?: CaptureCountrySource | null;
  /** Chosen Feeling id (sent as `emotion`; distinct from song / musicGenre). */
  emotion: string | null;
  /** Chosen Topic id (also sent as theme). */
  topic: string | null;
  /** @deprecated use emotion — kept for older local ledgers. */
  vibe: string | null;
  hasRecording: boolean;
  /** Server / chosen Topic id used when looking for matches. */
  theme: string;
  tags: string[];
  subjects: string[];
  reach: ReachProgress;
}

export interface ReachProgress {
  /** How many times the app has looked for a match for this Ripple. */
  passes: number;
  lastPassAt: string | null;
  /** Photos this Ripple has already been offered to (reset per new upload / Ripple). */
  offeredIds: string[];
}

/** A photo that could match a Ripple. */
export interface Candidate {
  id: string;
  /** Server similarity score. Higher is closer. */
  score: number;
  uri: string;
  createdAt: string | null;
  theme: string | null;
  emotion: string | null;
  /** Optional capture time (ISO) — used by Match bonuses / sample fixtures. */
  takenAt?: string | null;
  /** Optional capture country — used by Match bonuses / sample fixtures. */
  countryCode?: string | null;
  /**
   * True when this candidate's owner already has a pending "same" offer
   * aimed at the voter's Ripple photo (`voterPhotoId` on findCandidates).
   */
  wavedAtYou?: boolean;
}

/** A same-vote the user sent — waiting on the other person to respond. */
export interface SentRipple {
  id: string;
  myPhotoId: string;
  theirPhotoId: string;
  sentAt: string | null;
  myUri?: string | null;
  theirUri?: string | null;
  theirEmotion?: string | null;
  theirTopic?: string | null;
}

/** Someone else's Ripple reached one of the user's photos. */
export interface Offer {
  id: string;
  myPhotoId: string;
  theirPhotoId: string;
  createdAt: string | null;
  /** Your photo URI when the inbox card includes it (data: or https). */
  myUri?: string | null;
  /** Their photo URI when the inbox card includes it (data: or https). */
  theirUri?: string | null;
  theirEmotion?: string | null;
  theirTopic?: string | null;
  theirCountryCode?: string | null;
}
