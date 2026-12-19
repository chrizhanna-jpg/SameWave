import type { Candidate } from "@/core/types";

import {
  needsAuthPhotoImageUrl,
  resolvePrefetchImageUrl,
} from "@/core/authenticatedImagePrefetch";

type PreviewUrlFn = (
  uri: string | null | undefined,
  photoId?: string | null,
) => string | null;

export function collectMatchCandidatePrefetchUrls(input: {
  row: Candidate;
  previewUrl: PreviewUrlFn;
}): { display: string | null; preview: string | null } {
  const display =
    input.row.uri && input.row.uri.length > 0 ? input.row.uri : null;
  const inline =
    typeof input.row.previewUri === "string" &&
    input.row.previewUri.trim().startsWith("data:")
      ? input.row.previewUri.trim()
      : null;
  const preview = inline ?? input.previewUrl(display, input.row.id);
  return { display, preview };
}

function prefetchDisplayForRow(input: {
  row: Candidate;
  display: string | null;
  previewUrl: PreviewUrlFn;
  warmPublicUrl: (url: string) => void;
}): void {
  const { row, display, previewUrl, warmPublicUrl } = input;
  const displayAbs = display ? resolvePrefetchImageUrl(display) : null;
  const displayNeedsAuth = Boolean(displayAbs && needsAuthPhotoImageUrl(displayAbs));

  if (display && displayAbs && !displayNeedsAuth) {
    warmPublicUrl(display);
    return;
  }

  // Closed-release speed: warm public deck-preview only. Authed HD loads when
  // Photo mounts (no per-card authed warm-up — regression 1b4e5b9).
  const derived = previewUrl(display, row.id);
  if (derived) warmPublicUrl(derived);
}

/** Deck-preview slots to warm as soon as the candidate list arrives (cold open). */
export const MATCH_DECK_LEAD_PREFETCH_COUNT = 8;

/** Warm the first N public deck-previews the moment a deck is known (before first Pass). */
export function prefetchMatchDeckLead(input: {
  deck: Candidate[];
  previewUrl: PreviewUrlFn;
  warmPublicUrl?: (url: string) => void;
  count?: number;
}): void {
  prefetchMatchCandidateImages({
    deck: input.deck,
    startIndex: 0,
    count: input.count ?? MATCH_DECK_LEAD_PREFETCH_COUNT,
    previewUrl: input.previewUrl,
    warmPublicUrl: input.warmPublicUrl,
  });
}

/** Prefetch deck-preview (public) for upcoming Match bottom candidates. */
export function prefetchMatchCandidateImages(input: {
  deck: Candidate[];
  startIndex: number;
  count: number;
  previewUrl: PreviewUrlFn;
  warmPublicUrl?: (url: string) => void;
}): void {
  const warmPublicUrl = input.warmPublicUrl ?? (() => {});
  const { deck, startIndex, count, previewUrl } = input;
  for (let offset = 0; offset < count; offset++) {
    const row = deck[startIndex + offset];
    if (!row) continue;
    const { display, preview } = collectMatchCandidatePrefetchUrls({
      row,
      previewUrl,
    });
    const previewIsInlineData =
      typeof preview === "string" && preview.trim().startsWith("data:");
    if (preview && !previewIsInlineData) warmPublicUrl(preview);
    prefetchDisplayForRow({
      row,
      display,
      previewUrl,
      warmPublicUrl,
    });
  }
}