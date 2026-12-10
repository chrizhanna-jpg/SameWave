import type { Offer, SentRipple, Wave } from "@/core/types";
import { sortNewestFirst } from "@/core/waves";
import type { PastMoment } from "@/core/pastMoments";
import type { HistoryPhoto } from "@/core/history";
import { findWaveByPhotos } from "@/core/waves";

/** Upload-only rows for Account → Past moments (not pending/mutual Ripples). */
export function isUploadOnlyPastMoment(moment: PastMoment): boolean {
  return !moment.waveId && !moment.echoAttached;
}

export type UploadMomentRow = {
  photoId: string;
  uri: string | null;
  moment: PastMoment | null;
  sentAt: string | null;
};

export function buildUploadMomentRows(input: {
  pastMoments: PastMoment[] | null;
  pastMomentsError: boolean;
  history: readonly HistoryPhoto[];
  waves: readonly Wave[];
  offers: readonly Offer[];
  pendingOfferPhotoIds: ReadonlySet<string>;
}): UploadMomentRow[] {
  const { pastMoments, pastMomentsError, history, waves, offers, pendingOfferPhotoIds } =
    input;
  const fromServer = pastMoments !== null;
  if (fromServer) {
    return pastMoments
      .filter(isUploadOnlyPastMoment)
      .map((m) => {
        const local = history.find((h) => h.photoId === m.id);
        const wave =
          (m.waveId ? waves.find((w) => w.id === m.waveId) : null) ??
          waves.find((w) => w.mine.photoId === m.id || w.theirs.photoId === m.id);
        return {
          photoId: m.id,
          uri: local?.uri ?? wave?.mine.uri ?? null,
          moment: m,
          sentAt: m.createdAt,
        };
      });
  }
  if (pastMomentsError) {
    const offerMine = new Set(offers.map((o) => o.myPhotoId));
    return history
      .filter((photo) => {
        const paired = waves.find(
          (w) => w.mine.photoId === photo.photoId || w.theirs.photoId === photo.photoId,
        );
        if (paired) return false;
        if (offerMine.has(photo.photoId) || pendingOfferPhotoIds.has(photo.photoId)) {
          return false;
        }
        return true;
      })
      .map((photo) => ({
        photoId: photo.photoId,
        uri: photo.uri,
        moment: null,
        sentAt: photo.sentAt,
      }));
  }
  return [];
}

/** Pending inbox Ripples (two-photo), not yet caught as Waves. */
export function buildAccountRippleOffers(
  offers: readonly Offer[],
  waves: readonly Wave[],
): Offer[] {
  return offers.filter(
    (offer) => !findWaveByPhotos(waves, offer.myPhotoId, offer.theirPhotoId),
  );
}

/** Outgoing Ripples the user sent that have not become Waves yet. */
export function buildAccountSentRipples(
  sent: readonly SentRipple[],
  waves: readonly Wave[],
): SentRipple[] {
  return sortNewestFirst(
    sent.filter(
      (row) => !findWaveByPhotos(waves, row.myPhotoId, row.theirPhotoId),
    ),
    (row) => row.sentAt,
  );
}

export const ACCOUNT_WAVES_YOU_CREATED_TITLE = "Waves you made";
export const ACCOUNT_WAVES_OTHERS_SENT_TITLE = "Waves other people sent you";

export const ACCOUNT_WAVES_CREATED_MENU_SUBTITLE =
  "You waved back on their Ripple";
export const ACCOUNT_WAVES_RECEIVED_MENU_SUBTITLE =
  "Their Wave in response to your Ripple";

export const ACCOUNT_WAVES_CREATED_EMPTY =
  "When you make a Wave from someone's Ripple, it appears here.";
export const ACCOUNT_WAVES_RECEIVED_EMPTY =
  "When someone waves on your Ripple and you match, it appears here.";

export type AccountWavesFilter = "created" | "received";

export function parseAccountWavesFilter(
  raw: string | string[] | undefined,
): AccountWavesFilter {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return value === "received" ? "received" : "created";
}

/**
 * Resolve who offered the first same-vote for Account “Your Waves” sections.
 * Prefers vote timestamps; falls back to `youSentFirst` from the API.
 */
export function resolveWaveStartedByMe(wave: Wave): boolean | null {
  if (wave.startedByMe === true || wave.startedByMe === false) {
    return wave.startedByMe;
  }
  if (wave.youSentFirst === true || wave.youSentFirst === false) {
    return wave.youSentFirst;
  }
  return null;
}

/** Split mutual Waves for Account by who sent the first same-vote. */
export function splitAccountWavesByStarter(waves: readonly Wave[]): {
  wavesYouCreated: Wave[];
  wavesOthersSentYou: Wave[];
} {
  const wavesYouCreated: Wave[] = [];
  const wavesOthersSentYou: Wave[] = [];
  for (const wave of sortNewestFirst(waves, (w) => w.formedAt)) {
    const starter = resolveWaveStartedByMe(wave);
    if (starter === true) wavesOthersSentYou.push(wave);
    else if (starter === false) wavesYouCreated.push(wave);
  }
  return { wavesYouCreated, wavesOthersSentYou };
}