/**
 * Pure helpers for owner remove-upload vote + notice logic (unit-tested).
 */
export type MutualEchoParticipant = {
  photoLowId: string;
  photoHighId: string;
  userLowId: string;
  userHighId: string;
};

/** Non-owner voters whose same vote on `removedPhotoId` underpins a mutual Wave. */
export function protectedInboundVotersForMutualWaves(
  mutualEchoes: readonly MutualEchoParticipant[],
  removedPhotoId: string,
): Set<string> {
  const protectedVoters = new Set<string>();
  for (const echo of mutualEchoes) {
    if (echo.photoLowId === removedPhotoId) {
      protectedVoters.add(echo.userHighId);
    } else if (echo.photoHighId === removedPhotoId) {
      protectedVoters.add(echo.userLowId);
    }
  }
  return protectedVoters;
}

export function noticeRecipientsForPendingEchoes(
  pendingEchoes: readonly { userLowId: string; userHighId: string }[],
  ownerUserId: string,
): Set<string> {
  const ids = new Set<string>();
  for (const echo of pendingEchoes) {
    if (echo.userLowId !== ownerUserId) ids.add(echo.userLowId);
    if (echo.userHighId !== ownerUserId) ids.add(echo.userHighId);
  }
  return ids;
}