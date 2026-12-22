/**
 * Waves tab badge = pending Ripples awaiting reply + NEW unseen caught Waves.
 * Hide at 0; display caps at 99+.
 */

/** Bundle / Play closed-test regression marker — Build 81. */
export const BUILD_81_SHIP_MARKER = "samewave-build-81-no-self-wave-badge";

export function wavesTabBadgeCount(
  pendingRipples: number,
  unseenCaughtWaves: number,
): number {
  const pending = Math.max(0, Math.floor(pendingRipples) || 0);
  const unseen = Math.max(0, Math.floor(unseenCaughtWaves) || 0);
  return pending + unseen;
}

/** Label shown inside the badge (empty string → hide). */
export function wavesTabBadgeLabel(count: number): string {
  if (count <= 0) return "";
  if (count > 99) return "99+";
  return String(count);
}
