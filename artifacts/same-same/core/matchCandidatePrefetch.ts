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
    if (preview) warmPublicUrl(preview);
    prefetchDisplayForRow({
      row,
      display,
      previewUrl,
      warmPublicUrl,
    });
  }
}