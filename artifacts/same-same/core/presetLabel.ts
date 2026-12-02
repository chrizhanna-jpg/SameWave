/**
 * Humanize a preset id when the client has no catalog entry
 * (offline, older build, or unknown server-added id).
 * e.g. "newborn" → "Newborn", "coffee" → "Coffee".
 */
export function humanizePresetId(id: string | null | undefined): string | null {
  if (!id) return null;
  const trimmed = id.trim();
  if (!trimmed) return null;
  // Keep suggestion ids (s:…) readable without inventing a label.
  if (trimmed.includes(":")) return trimmed;
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}
