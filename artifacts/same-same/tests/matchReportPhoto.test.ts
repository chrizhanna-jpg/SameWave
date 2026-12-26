/**
 * Hidden Report this photo on Matching — tap the candidate photo to reveal.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  MATCH_REPORT_DONE_LABEL,
  MATCH_REPORT_LABEL,
  BUILD_91_MATCH_TAP_REPORT_MARKER,
  MATCH_REPORT_PHOTO_MARKER,
  MATCH_REPORT_REASON,
  applyMatchReportAdvance,
  matchReportCandidatePhotoId,
  matchReportRevealVisible,
  toggleMatchReportReveal,
} from "../core/matchReportPhoto";
import { shouldStartForegroundFetch } from "../core/matchDeckLoad";

const here = path.dirname(fileURLToPath(import.meta.url));

function read(rel: string): string {
  return readFileSync(path.join(here, "..", rel), "utf8");
}

test("Match report helpers never target the user's own photo", () => {
  assert.equal(MATCH_REPORT_PHOTO_MARKER, "samewave-match-hidden-report-photo");
  assert.equal(BUILD_91_MATCH_TAP_REPORT_MARKER, "samewave-build-91-match-tap-report");
  assert.equal(MATCH_REPORT_REASON, "inappropriate");
  assert.equal(MATCH_REPORT_LABEL, "Report this photo");
  assert.equal(MATCH_REPORT_DONE_LABEL, "Reported");
  assert.equal(matchReportCandidatePhotoId("theirs", "mine"), "theirs");
  assert.equal(matchReportCandidatePhotoId("mine", "mine"), null);
  assert.equal(matchReportCandidatePhotoId("", "mine"), null);
  assert.equal(matchReportCandidatePhotoId(null, "mine"), null);
});

test("tapping the candidate photo toggles Report this photo", () => {
  assert.equal(toggleMatchReportReveal(false), true);
  assert.equal(toggleMatchReportReveal(true), false);
  assert.equal(
    matchReportRevealVisible({
      revealed: false,
      hasCandidate: true,
      load: "ready",
      actionsVisible: true,
    }),
    false,
  );
  assert.equal(
    matchReportRevealVisible({
      revealed: true,
      hasCandidate: true,
      load: "ready",
      actionsVisible: true,
    }),
    true,
  );
  assert.equal(
    matchReportRevealVisible({
      revealed: true,
      hasCandidate: true,
      load: "ready",
      actionsVisible: false,
    }),
    false,
  );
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

test("Match has no Discover button; tap candidate photo reveals quiet Report", () => {
  const match = read("app/match.tsx");
  const wave = read("app/wave/[id].tsx");
  assert.match(match, /MATCH_REPORT_PHOTO_MARKER/);
  assert.match(match, /samewave-match-hidden-report-photo/);
  assert.match(match, /samewave-build-91-match-tap-report/);
  assert.match(match, /samewave-build-90-ripple-auto-return/);
  assert.doesNotMatch(match, /accessibilityLabel="Discover"/);
  assert.doesNotMatch(match, /⌃ Discover/);
  assert.doesNotMatch(match, /<Frost kind="card"/);
  assert.doesNotMatch(match, /PanResponder/);
  assert.doesNotMatch(match, /setDetails/);
  assert.match(match, /toggleMatchReportReveal/);
  assert.match(match, /onCandidatePhotoPress/);
  assert.match(match, /accessibilityLabel="Their photo"/);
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
});
