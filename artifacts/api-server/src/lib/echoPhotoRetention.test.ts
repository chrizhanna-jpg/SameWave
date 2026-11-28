import assert from "node:assert/strict";
import { test } from "node:test";

import { expiredIdsNotInEchoes } from "./echoPhotoRetention";

test("expiredIdsNotInEchoes skips photos that sit in a ripple or wave", () => {
  assert.deepEqual(
    expiredIdsNotInEchoes(["a", "b", "c"], ["b", "d"]),
    ["a", "c"],
  );
  assert.deepEqual(expiredIdsNotInEchoes(["a"], []), ["a"]);
  assert.deepEqual(expiredIdsNotInEchoes(["a"], ["a"]), []);
});
