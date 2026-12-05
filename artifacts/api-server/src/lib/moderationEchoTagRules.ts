/**
 * Read-only Ripple / Wave tag rules for moderator thumbnails (echoes table).
 */
export type PhotoEchoTags = {
  inRipple: boolean;
  inWave: boolean;
};

export function emptyPhotoEchoTags(): PhotoEchoTags {
  return { inRipple: false, inWave: false };
}

/**
 * Matches echoes route semantics: Ripple = pending inbox echo on the photo;
 * Wave = mutual echo (mutual_at set / state mutual).
 */
export function echoRowTagsPhoto(
  state: string,
  pendingFromUserId: string | null | undefined,
  mutualAt: Date | string | null | undefined,
): PhotoEchoTags {
  const isWave =
    String(state) === "mutual" ||
    (mutualAt != null && mutualAt !== "");
  const isRipple =
    !isWave &&
    String(state) === "pending" &&
    pendingFromUserId != null &&
    String(pendingFromUserId).trim() !== "";
  return { inRipple: isRipple, inWave: isWave };
}