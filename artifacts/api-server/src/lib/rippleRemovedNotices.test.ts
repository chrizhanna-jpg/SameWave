import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "../../../..");

test("notice message is exact single-line copy", () => {
  const src = readFileSync(path.join(here, "rippleRemovedNotices.ts"), "utf8");
  const match = src.match(
    /RIPPLE_REMOVED_NOTICE_MESSAGE\s*=\s*\n?\s*"([^"]+)"/,
  );
  assert.ok(match?.[1]);
  assert.equal(
    match[1],
    "That moment was removed by its owner, so the Ripple has gone.",
  );
});

test("notices routes and removeOwnerUpload queue notices", () => {
  const notices = readFileSync(path.join(here, "../routes/notices.ts"), "utf8");
  assert.match(notices, /\/notices\/ripple-removed/);
  assert.match(notices, /ripple-removed\/ack/);

  const removeLib = readFileSync(path.join(here, "removeOwnerUpload.ts"), "utf8");
  assert.match(removeLib, /queueRippleRemovedNotices/);
  assert.match(removeLib, /ne\(votesTable\.voterUserId/);
  assert.match(removeLib, /protectedInboundVotersForMutualWaves/);

  const mobile = readFileSync(
    path.join(repoRoot, "artifacts/same-same/core/rippleRemovedNoticeMessage.ts"),
    "utf8",
  );
  assert.match(mobile, /That moment was removed by its owner/);
});