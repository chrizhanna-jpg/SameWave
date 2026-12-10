/** Mutable active Feeling ids from catalog_feelings (avoids circular imports). */

let activeFeelingIds = new Set<string>();

export function setActiveFeelingIds(ids: Iterable<string>): void {
  activeFeelingIds = new Set(ids);
}

export function peekActiveFeelingIds(): ReadonlySet<string> {
  return activeFeelingIds;
}