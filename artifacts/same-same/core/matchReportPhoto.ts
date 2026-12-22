/**
 * Hidden Match report — same reveal as Wave/pairs (`app/wave/[id].tsx`):
 * swipe up (dy < -40) or Discover opens a Frost sheet; **Report this photo**
 * stays off the main chrome. Reports only the other person's candidate.
 */

export const MATCH_REPORT_PHOTO_MARKER = "samewave-match-hidden-report-photo";

/** Same reason string as Wave pair `onReport`. */
export const MATCH_REPORT_REASON = "inappropriate";

export const MATCH_REPORT_LABEL = "Report this photo";
export const MATCH_REPORT_DONE_LABEL = "Reported";

/** Same PanResponder thresholds as `app/wave/[id].tsx`. */
export const MATCH_REPORT_PAN_MOVE_PX = 12;
export const MATCH_REPORT_SWIPE_OPEN_DY = -40;
export const MATCH_REPORT_SWIPE_CLOSE_DY = 40;

export function matchReportPanShouldCapture(dx: number, dy: number): boolean {
  return Math.abs(dy) > MATCH_REPORT_PAN_MOVE_PX && Math.abs(dy) > Math.abs(dx);
}

export function matchReportSwipeOpens(dy: number): boolean {
  return dy < MATCH_REPORT_SWIPE_OPEN_DY;
}

export function matchReportSwipeCloses(dy: number): boolean {
  return dy > MATCH_REPORT_SWIPE_CLOSE_DY;
}

/**
 * Photo id to report. Never the signed-in user's own photo.
 * Returns null when there is no candidate or the ids collide.
 */
export function matchReportCandidatePhotoId(
  candidateId: string | null | undefined,
  myPhotoId: string | null | undefined,
): string | null {
  const theirs = typeof candidateId === "string" ? candidateId.trim() : "";
  const mine = typeof myPhotoId === "string" ? myPhotoId.trim() : "";
  if (!theirs) return null;
  if (mine && theirs === mine) return null;
  return theirs;
}

export type MatchReportDeckSession<T extends { id: string }> = {
  deck: T[];
  index: number;
  load: "loading" | "ready" | "empty" | "error";
  seenIds: string[];
  offeredIds: string[];
  candidateFetches: number;
};

/**
 * After a report: mark the candidate seen/excluded and advance on the
 * existing deck. Does not reload `/photos/candidates` or set load to loading.
 */
export function applyMatchReportAdvance<T extends { id: string }>(
  session: MatchReportDeckSession<T>,
): { advanced: boolean; reportedId: string | null } {
  const current = session.deck[session.index];
  if (!current) return { advanced: false, reportedId: null };
  session.seenIds = [...new Set([...session.seenIds, current.id])];
  session.offeredIds = [...new Set([...session.offeredIds, current.id])];
  const next = session.index + 1;
  if (next < session.deck.length) {
    session.index = next;
    session.load = "ready";
    return { advanced: true, reportedId: current.id };
  }
  session.load = "ready";
  return { advanced: false, reportedId: current.id };
}
