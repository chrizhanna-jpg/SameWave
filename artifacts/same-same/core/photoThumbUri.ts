/**
 * Derive a cheap thumb URI for progressive photo loads.
 * R2 display → deck-preview; authenticated /image → ?w=400.
 * Never invents hosts or touches stored originals.
 */

/** Long-edge width for /image?w= thumbs (matches deck-preview scale). */
export const PHOTO_THUMB_MAX_WIDTH = 480;

/**
 * Best-effort thumb for a Wave / inbox display URI.
 * Returns null when no cheaper variant can be derived.
 */
export function photoThumbUriFromDisplay(
  uri: string | null | undefined,
): string | null {
  const raw = uri?.trim() ?? "";
  if (!raw) return null;

  // Public R2 (or any path) …/display → …/deck-preview
  if (/\/display(?:\?|$)/.test(raw)) {
    return raw.replace(/\/display(?=\?|$)/, "/deck-preview");
  }

  // Authenticated stream: /api/photos/:id/image → add/replace w=
  if (/\/api\/photos\/[^/?#]+\/image(?:\?|$)/.test(raw)) {
    try {
      // Absolute or relative — URL needs a base for relative paths.
      const base = "https://samewave.invalid";
      const parsed = new URL(raw, base);
      parsed.searchParams.set("w", String(PHOTO_THUMB_MAX_WIDTH));
      const out = parsed.toString();
      return raw.startsWith("http") ? out : out.replace(base, "");
    } catch {
      const join = raw.includes("?") ? "&" : "?";
      return `${raw}${join}w=${PHOTO_THUMB_MAX_WIDTH}`;
    }
  }

  return null;
}
