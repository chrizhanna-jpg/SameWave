function isoOrNull(v: unknown): string | null {
  if (v == null) return null;
  const d = v instanceof Date ? v : new Date(String(v));
  const ms = d.getTime();
  return Number.isFinite(ms) ? d.toISOString() : null;
}

/** Read-only: who offered the first same-vote on this pair (no schema change). */
export function startedByMeFromVoteRows(
  row: Record<string, unknown>,
  meId: string,
  firstRippleUserId?: string | null,
): boolean | null {
  const myAt = isoOrNull(row.mySameVoteAt);
  const theirAt = isoOrNull(row.theirSameVoteAt);
  if (myAt && theirAt) {
    const tMine = Date.parse(myAt);
    const tTheirs = Date.parse(theirAt);
    if (Number.isFinite(tMine) && Number.isFinite(tTheirs)) {
      if (tMine < tTheirs) return true;
      if (tTheirs < tMine) return false;
    }
  }
  if (firstRippleUserId) return firstRippleUserId === meId;
  return null;
}