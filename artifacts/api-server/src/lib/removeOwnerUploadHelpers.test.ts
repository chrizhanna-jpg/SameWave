import assert from "node:assert/strict";
import { test } from "node:test";

import {
  noticeRecipientsForPendingEchoes,
  protectedInboundVotersForMutualWaves,
} from "./removeOwnerUploadHelpers";

test("protectedInboundVotersForMutualWaves keeps non-owner voters on mutual Waves", () => {
  const protectedSet = protectedInboundVotersForMutualWaves(
    [
      {
        photoLowId: "removed",
        photoHighId: "other",
        userLowId: "owner",
        userHighId: "voter_a",
      },
      {
        photoLowId: "x",
        photoHighId: "removed",
        userLowId: "voter_b",
        userHighId: "owner",
      },
    ],
    "removed",
  );
  assert.deepEqual([...protectedSet].sort(), ["voter_a", "voter_b"]);
});

test("noticeRecipientsForPendingEchoes excludes owner only", () => {
  const ids = noticeRecipientsForPendingEchoes(
    [
      { userLowId: "owner", userHighId: "alice" },
      { userLowId: "bob", userHighId: "owner" },
    ],
    "owner",
  );
  assert.deepEqual([...ids].sort(), ["alice", "bob"]);
});