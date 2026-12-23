/**
 * Hidden Match report — tap the candidate photo to reveal
 * **Report this photo**. Default Match chrome stays Skip / Ripple / Wave
 * plus the feeling/topic pill. Reports only the other person's candidate.
 */

export const MATCH_REPORT_PHOTO_MARKER = "samewave-match-hidden-report-photo";

/** Build 91 Play Internal testing marker — tap the candidate photo to report. */
export const BUILD_91_MATCH_TAP_REPORT_MARKER = "samewave-build-91-match-tap-report";

/** Same reason string as Wave pair `onReport`. */
export const MATCH_REPORT_REASON = "inappropriate";

export const MATCH_REPORT_LABEL = "Report this photo";
export const MATCH_REPORT_DONE_LABEL = "Reported";

/** Tap the candidate photo to show Report; tap again to hide. */
export function toggleMatchReportReveal(revealed: boolean): boolean {
  return !revealed;
}

export function matchReportRevealVisible(input: {
  revealed: boolean;
  hasCandidate: boolean;
  load: "loading" | "ready" | "empty" | "error";
  actionsVisible: boolean;
}): boolean {
  return (
    input.revealed &&
    input.hasCandidate &&
    input.load === "ready" &&
    input.actionsVisible
  );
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
