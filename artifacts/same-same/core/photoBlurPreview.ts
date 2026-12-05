/**
 * Opt-in blurred deck-preview while the HD display downloads.
 *
 * Off unless a screen passes `blurPreview`. Map, Account, Discover, and any
 * share card omit it and keep today's opacity-0-until-onLoad behaviour.
 *
 * The preview URL is derived on the client from the public R2 display object
 * (`…/photos/<id>/display` → `…/deck-preview`) or from the authed
 * `/api/photos/<id>/image` stream. No API field and no production deploy.
 * Local files, data URIs, stock CDN, and sample JPEGs have no preview.
 */

import { PHOTO_BLUR_IN_MS } from "./photoBlurIn";

/** Public R2 base for user photos. Display and deck-preview are sibling keys. */
export const R2_PUBLIC_PHOTO_BASE =
  "https://pub-3a1b018107ce45e59f0b7de33b8f4f04.r2.dev";

const UUID =
  "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";

/** Crossfade from the blurred preview onto the HD display. */
export const PHOTO_PREVIEW_CROSSFADE_MS = 220;

/**
 * Soft hold while `blurPreview` is on (Match, Wave load, Ripples received).
 * Starts when the source opens and overlaps the download — sharp at
 * max(download, hold), never the sum.
 */
export const PHOTO_BLUR_PREVIEW_HOLD_MS = PHOTO_BLUR_IN_MS;

/**
 * Client-side deck-preview URL, or null when this source has no preview.
 * `photoId` is used only when the display URI is missing or is the authed
 * image stream — never for file/data/stock sources.
 */
export function deckPreviewUrlFromDisplay(
  uri: string | null | undefined,
  photoId?: string | null,
): string | null {
  const raw = typeof uri === "string" ? uri.trim() : "";
  const local =
    !raw ||
    /^(file|content|data|asset|blob):/i.test(raw) ||
    raw.startsWith("test-photos:");
  if (raw && !local) {
    const pub = raw.match(
      new RegExp(
        `^(https:\\/\\/[^/?#]+\\.r2\\.dev)\\/photos\\/(${UUID})\\/display\\/?(?:[?#].*)?$`,
        "i",
      ),
    );
    if (pub?.[1] && pub[2]) return `${pub[1]}/photos/${pub[2]}/deck-preview`;

    const api = raw.match(
      new RegExp(
        `^(?:https?:\\/\\/[^/?#]+)?\\/api\\/photos\\/(${UUID})\\/image\\/?(?:[?#].*)?$`,
        "i",
      ),
    );
    if (api?.[1]) return `${R2_PUBLIC_PHOTO_BASE}/photos/${api[1]}/deck-preview`;
  }

  if (!raw || /\/api\/photos\//i.test(raw)) {
    const id = (photoId ?? "").trim();
    if (new RegExp(`^${UUID}$`, "i").test(id)) {
      return `${R2_PUBLIC_PHOTO_BASE}/photos/${id}/deck-preview`;
    }
  }
  return null;
}

/**
 * Time until sharp when the soft hold runs in parallel with the download.
 * Serial wait is download + hold. Overlap is max(download, hold).
 */
export function overlapSharpenWaitMs(input: {
  downloadMs: number;
  holdMs?: number;
}): number {
  const hold = Math.max(0, input.holdMs ?? PHOTO_BLUR_IN_MS);
  const download = Math.max(0, input.downloadMs);
  return Math.max(download, hold);
}

/** Soft hold still left once the HD frame has loaded. */
export function remainingHoldAfterLoadMs(input: {
  elapsedSinceOpenMs: number;
  holdMs?: number;
}): number {
  const hold = Math.max(0, input.holdMs ?? PHOTO_BLUR_IN_MS);
  return Math.max(0, hold - Math.max(0, input.elapsedSinceOpenMs));
}

/** Share capture uses the display URI. A deck-preview address is refused. */
export function uriForShareCapture(displayUri: string | null | undefined): string | null {
  if (typeof displayUri !== "string") return null;
  const trimmed = displayUri.trim();
  if (!trimmed || isDeckPreviewUri(trimmed)) return null;
  return trimmed;
}

export function isDeckPreviewUri(uri: string | null | undefined): boolean {
  if (!uri) return false;
  return /\/deck-preview(?:[?#]|$)/i.test(uri);
}
