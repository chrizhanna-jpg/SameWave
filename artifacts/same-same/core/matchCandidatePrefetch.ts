import type { Backend } from "@/backend/types";
import type { Candidate } from "@/core/types";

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
  const preview = input.previewUrl(display, input.row.id);
  return { display, preview };
}

/** Prefetch deck-preview and HD for upcoming Match bottom candidates. */
export function prefetchMatchCandidateImages(input: {
  backend: Backend;
  deck: Candidate[];
  startIndex: number;
  count: number;
  prefetch: (url: string) => void;
  previewUrl: PreviewUrlFn;
}): void {
  const { backend, deck, startIndex, count, prefetch, previewUrl } = input;
  for (let offset = 0; offset < count; offset++) {
    const row = deck[startIndex + offset];
    if (!row) continue;
    const { display, preview } = collectMatchCandidatePrefetchUrls({
      row,
      previewUrl,
    });
    if (preview) prefetch(preview);
    if (display && /^(https?:|data:)/i.test(display)) {
      prefetch(display);
      continue;
    }
    void backend.photoSource(row.id).then((source) => {
      if (source.uri && /^(https?:|data:)/i.test(source.uri)) {
        prefetch(source.uri);
      }
      const derived = previewUrl(source.uri, row.id);
      if (derived) prefetch(derived);
    });
  }
}