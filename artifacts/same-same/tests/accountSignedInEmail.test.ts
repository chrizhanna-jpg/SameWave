import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

test("Account shows primary email above Sign out", () => {
  const account = readFileSync(
    path.join(path.dirname(fileURLToPath(import.meta.url)), "../app/account.tsx"),
    "utf8",
  );
  assert.match(account, /useUser/);
  assert.match(account, /primaryEmailAddress/);
  assert.match(account, /signedInEmailLabel/);
  assert.match(account, /primaryEmail/);
  assert.match(account, /label="Sign out"/);
  const emailIdx = account.indexOf("Signed in as");
  const signOutIdx = account.indexOf('label="Sign out"');
  assert.ok(emailIdx >= 0 && signOutIdx > emailIdx);
});