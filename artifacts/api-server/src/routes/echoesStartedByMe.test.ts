import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const echoes = readFileSync(path.join(here, "echoes.ts"), "utf8");

test("GET /echoes/mine exposes startedByMe from pair vote timestamps", () => {
  assert.match(echoes, /startedByMeFromVoteRows/);
  assert.match(echoes, /pairVoteSql/);
  assert.match(echoes, /"mySameVoteAt"/);
  assert.match(echoes, /"theirSameVoteAt"/);
  assert.match(echoes, /startedByMe:/);
});

test("GET /echoes/mine maps mine/theirs from photos.user_id, not user_low_id", () => {
  assert.match(echoes, /pl\.user_id AS "lowPhotoUserId"/);
  assert.match(echoes, /ph\.user_id AS "highPhotoUserId"/);
  assert.match(echoes, /viewerOwnsLowPhoto\(row, meId\)/);
  assert.doesNotMatch(
    echoes,
    /const mine = lowId === meId \? lowSide : highSide/,
  );
});

test("pair vote SQL uses photo owners so swapped user_low_id slots still find the right votes", () => {
  assert.match(echoes, /WHEN pl\.user_id = \$\{userId\} THEN e\.photo_high_id/);
  assert.match(echoes, /WHEN pl\.user_id = \$\{userId\} THEN e\.photo_low_id/);
  assert.match(
    echoes,
    /v\.voter_user_id = pl\.user_id AND v\.photo_id = e\.photo_high_id/,
  );
  assert.doesNotMatch(
    echoes,
    /WHEN e\.user_low_id = \$\{user\.id\} THEN e\.photo_high_id/,
  );
});

test("POST /echoes/:id/respond writes the responder same-vote", () => {
  const respondAt = echoes.indexOf('router.post("/echoes/:id/respond"');
  const undoAt = echoes.indexOf('router.post("/echoes/:id/undo"');
  assert.ok(respondAt >= 0 && undoAt > respondAt);
  const respond = echoes.slice(respondAt, undoAt);
  assert.match(respond, /insert\(votesTable\)/);
  assert.match(respond, /verdict: "same"/);
  assert.match(respond, /voterPhotoId: sides\.myPhotoId/);
  assert.match(respond, /photoId: sides\.theirPhotoId/);
  assert.match(respond, /pairPhotoIdsForUser/);
});

test("historical one-vote Waves still resolve startedByMe without requiring both rows", () => {
  const helper = readFileSync(
    path.join(here, "../lib/echoViewer.ts"),
    "utf8",
  );
  assert.match(helper, /if \(mineOk && !theirsOk\) return true/);
  assert.match(helper, /if \(!mineOk && theirsOk\) return false/);
});
