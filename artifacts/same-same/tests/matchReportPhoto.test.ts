/**
 * Hidden Report this photo on Matching — same sheet pattern as Wave/pairs.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  MATCH_REPORT_DONE_LABEL,
  MATCH_REPORT_LABEL,
  MATCH_REPORT_PAN_MOVE_PX,
  MATCH_REPORT_PHOTO_MARKER,
  MATCH_REPORT_REASON,
  MATCH_REPORT_SWIPE_CLOSE_DY,
  MATCH_REPORT_SWIPE_OPEN_DY,
  applyMatchReportAdvance,
  matchReportCandidatePhotoId,
  matchReportPanShouldCapture,
  matchReportSwipeCloses,
  matchReportSwipeOpens,
} from "../core/matchReportPhoto";
import { shouldStartForegroundFetch } from "../core/matchDeckLoad";

const here = path.dirname(fileURLToPath(import.meta.url));

function read(rel: string): string {
  return readFileSync(path.join(here, "..", rel), "utf8");
}

test("Match report helpers never target the user's own photo", () => {
  assert.equal(MATCH_REPORT_PHOTO_MARKER, "samewave-match-hidden-report-photo");
  assert.equal(MATCH_REPORT_REASON, "inappropriate");
  assert.equal(MATCH_REPORT_LABEL, "Report this photo");
  assert.equal(MATCH_REPORT_DONE_LABEL, "Reported");
  assert.equal(matchReportCandidatePhotoId("theirs", "mine"), "theirs");
  assert.equal(matchReportCandidatePhotoId("mine", "mine"), null);
  assert.equal(matchReportCandidatePhotoId("", "mine"), null);
  assert.equal(matchReportCandidatePhotoId(null, "mine"), null);
});

test("Match report swipe thresholds match the Wave/pairs details sheet", () => {
  const wave = read("app/wave/[id].tsx");
  assert.match(wave, /Math\.abs\(g\.dy\) > 12 && Math\.abs\(g\.dy\) > Math\.abs\(g\.dx\)/);
  assert.match(wave, /if \(g\.dy < -40\) setDetails\(true\)/);
  assert.match(wave, /else if \(g\.dy > 40\) setDetails\(false\)/);
  assert.equal(MATCH_REPORT_PAN_MOVE_PX, 12);
  assert.equal(MATCH_REPORT_SWIPE_OPEN_DY, -40);
  assert.equal(MATCH_REPORT_SWIPE_CLOSE_DY, 40);
  assert.equal(matchReportPanShouldCapture(0, -13), true);
  assert.equal(matchReportPanShouldCapture(20, -13), false);
  assert.equal(matchReportSwipeOpens(-41), true);
  assert.equal(matchReportSwipeOpens(-40), false);
  assert.equal(matchReportSwipeCloses(41), true);
  assert.equal(matchReportSwipeCloses(40), false);
});

test("reporting a candidate advances the existing deck without a candidates reload", () => {
  const session = {
    deck: [{ id: "a" }, { id: "b" }, { id: "c" }],
    index: 0,
    load: "ready" as const,
    seenIds: [] as string[],
    offeredIds: [] as string[],
    candidateFetches: 1,
  };
  const fetchesBefore = session.candidateFetches;
  const reportedId = matchReportCandidatePhotoId(session.deck[session.index]!.id, "mine");
  assert.equal(reportedId, "a");
  const result = applyMatchReportAdvance(session);
  assert.equal(result.reportedId, "a");
  assert.equal(result.advanced, true);
  assert.equal(session.index, 1);
  assert.equal(session.deck[session.index]!.id, "b");
  assert.equal(session.load, "ready");
  assert.deepEqual(session.seenIds, ["a"]);
  assert.deepEqual(session.offeredIds, ["a"]);
  assert.equal(session.candidateFetches, fetchesBefore);
  assert.equal(
    shouldStartForegroundFetch({
      myPhotoId: "mine",
      fetchedForPhotoId: "mine",
      inFlightPhotoId: null,
      retry: false,
    }),
    false,
  );
});

test("Match hides Report this photo in the same Discover sheet as Wave/pairs", () => {
  const match = read("app/match.tsx");
  const wave = read("app/wave/[id].tsx");
  assert.match(match, /MATCH_REPORT_PHOTO_MARKER/);
  assert.match(match, /samewave-match-hidden-report-photo/);
  assert.match(match, /PanResponder/);
  assert.match(match, /matchReportPanShouldCapture/);
  assert.match(match, /matchReportSwipeOpens/);
  assert.match(match, /setDetails\(true\)/);
  assert.match(match, /accessibilityLabel="Discover"/);
  assert.match(match, /accessibilityLabel="Hide details"/);
  assert.match(wave, /kind="quiet"/);
  assert.match(wave, /tone="ember"/);
  assert.match(match, /kind="quiet"/);
  assert.match(match, /tone="ember"/);
  assert.match(match, /MATCH_REPORT_LABEL/);
  assert.match(match, /MATCH_REPORT_DONE_LABEL/);
  assert.match(match, /backend\.reportPhoto\(/);
  assert.match(match, /matchReportCandidatePhotoId/);
  assert.match(match, /MATCH_REPORT_REASON/);

  const reportHandler = match.slice(
    match.indexOf("const onReportCandidate"),
    match.indexOf("const candidate = deck[index]"),
  );
  assert.ok(reportHandler.length > 80);
  assert.match(reportHandler, /backend\.reportPhoto\(photoId, MATCH_REPORT_REASON\)/);
  assert.match(reportHandler, /beginPassHold\(current\)/);
  assert.match(reportHandler, /advance\(current\.id\)/);
  assert.doesNotMatch(reportHandler, /loadInitial/);
  assert.doesNotMatch(reportHandler, /setLoad\("loading"\)/);
  assert.doesNotMatch(reportHandler, /retryDeck/);
  assert.doesNotMatch(reportHandler, /backend\.reportPhoto\(myPhotoId/);

  const actions = match.slice(match.indexOf("{showActions ? ("), match.indexOf("</Animated.View>"));
  assert.doesNotMatch(actions, /Report this photo/);
  assert.doesNotMatch(actions, /MATCH_REPORT_LABEL/);
  assert.match(match, /<Frost kind="card"/);
});
