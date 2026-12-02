import assert from "node:assert/strict";
import { test } from "node:test";

import { recordMatchPresentation } from "./matchPresentation";

test("recordMatchPresentation no-ops on zero/negative counts without throwing", async () => {
  await recordMatchPresentation({ photoCount: 0 });
  await recordMatchPresentation({ photoCount: -3 });
  await recordMatchPresentation({ photoCount: Number.NaN });
});

test("recordMatchPresentation swallows missing-table errors", async () => {
  // Table may be absent in unit CI — must not throw.
  await recordMatchPresentation({
    photoCount: 2,
    emotion: "joy",
    topic: "pets",
  });
});
