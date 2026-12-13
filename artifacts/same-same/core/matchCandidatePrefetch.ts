import type { Backend, ImageSource } from "@/backend/types";
import type { Candidate } from "@/core/types";

import {
  needsAuthPhotoImageUrl,
  resolvePrefetchImageUrl,
} from "@/core/authenticatedImagePrefetch";
import { cachedPhotoSource } from "@/core/cachedPhotoSource";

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
  backend: Backend;
  row: Candidate;
  display: string | null;
  previewUrl: PreviewUrlFn;
  warmPublicUrl: (url: string) => void;
  warmAuthedSource: (source: ImageSource) => void;
}): void {
  const { backend, row, display, previewUrl, warmPublicUrl, warmAuthedSource } =
    input;
  const displayAbs = display ? resolvePrefetchImageUrl(display) : null;
  const displayNeedsAuth = Boolean(displayAbs && needsAuthPhotoImageUrl(displayAbs));

  if (display && displayAbs && !displayNeedsAuth) {
    warmPublicUrl(display);
    return;
  }

  void cachedPhotoSource(backend, row.id).then((source) => {
    warmAuthedSource(source);
    const derived = previewUrl(source.uri, row.id);
    if (derived) warmPublicUrl(derived);
  });
}

/** Prefetch deck-preview (public) and authed HD for upcoming Match bottom candidates. */
export function prefetchMatchCandidateImages(input: {
  backend: Backend;
  deck: Candidate[];
  startIndex: number;
  count: number;
  previewUrl: PreviewUrlFn;
  warmPublicUrl?: (url: string) => void;
  warmAuthedSource?: (source: ImageSource) => void;
}): void {
  const warmPublicUrl = input.warmPublicUrl ?? (() => {});
  const warmAuthedSource = input.warmAuthedSource ?? (() => {});
  const { backend, deck, startIndex, count, previewUrl } = input;
  for (let offset = 0; offset < count; offset++) {
    const row = deck[startIndex + offset];
    if (!row) continue;
    const { display, preview } = collectMatchCandidatePrefetchUrls({
      row,
      previewUrl,
    });
    if (preview) warmPublicUrl(preview);
    prefetchDisplayForRow({
      backend,
      row,
      display,
      previewUrl,
      warmPublicUrl,
      warmAuthedSource,
    });
  }
}