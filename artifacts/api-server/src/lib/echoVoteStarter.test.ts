import assert from "node:assert/strict";
import { test } from "node:test";

import { startedByMeFromVoteRows } from "./echoVoteStarter.ts";

test("startedByMeFromVoteRows: chris rippled first despite swapped echo user columns", () => {
  const chris = "ea2a7866-81ce-4177-9369-b7bf553a4b70";
  const row = {
    mySameVoteAt: "2026-12-10T15:50:20.347Z",
    theirSameVoteAt: "2026-12-10T15:50:39.141Z",
    firstRippleUserId: chris,
  };
  assert.equal(startedByMeFromVoteRows(row, chris, chris), true);
  const hollyOwnerRow = {
    mySameVoteAt: "2026-12-10T15:50:39.141Z",
    theirSameVoteAt: "2026-12-10T15:50:20.347Z",
    firstRippleUserId: chris,
  };
  assert.equal(
    startedByMeFromVoteRows(hollyOwnerRow, "e1288e25-75c6-48ca-ad69-096d472e0d91", chris),
    false,
  );
});

test("startedByMeFromVoteRows falls back to firstRippleUserId when vote times missing", () => {
  const me = "user-a";
  const row = { mySameVoteAt: null, theirSameVoteAt: null, firstRippleUserId: me };
  assert.equal(startedByMeFromVoteRows(row, me, me), true);
  assert.equal(startedByMeFromVoteRows(row, "user-b", me), false);
});