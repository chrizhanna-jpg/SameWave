/** Canonical (low, high) photo-pair ordering — lexicographic photo ids. */
export function orderPair<A>(
  aId: string,
  bId: string,
  aPayload: A,
  bPayload: A,
): { lowId: string; highId: string; lowPayload: A; highPayload: A } {
  if (aId < bId) {
    return { lowId: aId, highId: bId, lowPayload: aPayload, highPayload: bPayload };
  }
  return { lowId: bId, highId: aId, lowPayload: bPayload, highPayload: aPayload };
}

/** Viewer-relative mine/theirs from photo ownership (not denormalized echo user columns). */
export function frameEchoSidesForViewer<T>(
  meId: string,
  lowOwnerId: string,
  lowSide: T,
  highSide: T,
): { mine: T; theirs: T } {
  const mine = meId === lowOwnerId ? lowSide : highSide;
  const theirs = meId === lowOwnerId ? highSide : lowSide;
  return { mine, theirs };
}