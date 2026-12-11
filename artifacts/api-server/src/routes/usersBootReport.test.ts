import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));

test("boot-report route is authenticated and logs without PII", () => {
  const users = readFileSync(path.join(here, "users.ts"), "utf8");
  assert.match(users, /POST \/api\/users\/me\/boot-report/);
  assert.match(users, /resolveUserFromRequest/);
  assert.match(users, /userId: user\.id/);
  assert.doesNotMatch(users, /logger\.info\([\s\S]*authId/);
});