/**
 * Chris (28 Nov): 7-day cleanup applies only to photos in neither a ripple
 * nor a wave. Pure helpers live here so unit tests never need DATABASE_URL.
 */

/** Expired photo ids that are safe to hard-delete (not referenced by any echo). */
export function expiredIdsNotInEchoes(
  expiredIds: readonly string[],
  echoPhotoIds: readonly string[],
): string[] {
  const attached = new Set(echoPhotoIds);
  return expiredIds.filter((id) => !attached.has(id));
}
