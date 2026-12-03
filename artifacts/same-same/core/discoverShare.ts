/**
 * Discover share: discovery text for the OS sheet / baked into a share image.
 * Never includes names, account details, or GPS coordinates.
 */

export type DiscoverShareCopy = {
  headline: string;
  placeNote: string | null;
  facts: string | null;
};

/** Plain-text message (fallback when photos cannot be attached). */
export function discoverShareMessage(copy: DiscoverShareCopy): string {
  const parts = [copy.headline.trim()];
  if (copy.placeNote?.trim()) parts.push(copy.placeNote.trim());
  if (copy.facts?.trim()) parts.push(copy.facts.trim());
  parts.push("Shared from SameWave");
  return parts.filter(Boolean).join("\n");
}

/** True when at least one photo URI can be drawn into the share card. */
export function canShareDiscoverPhotos(
  mineUri: string | null | undefined,
  theirsUri: string | null | undefined,
): boolean {
  return Boolean(mineUri?.trim() || theirsUri?.trim());
}

export function isShareCancelError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const message = String((error as { message?: unknown }).message ?? "");
  return /cancel|dismiss/i.test(message);
}
