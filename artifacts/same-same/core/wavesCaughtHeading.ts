/** Waves caught section meta: unopened count, not total Waves on the map. */
export function wavesCaughtHeadingMeta(unopenedCount: number): string {
  const n = Math.max(0, Math.floor(unopenedCount) || 0);
  return `(${n} new)`;
}