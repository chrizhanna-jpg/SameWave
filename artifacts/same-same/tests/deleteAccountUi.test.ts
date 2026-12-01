import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const account = readFileSync(path.join(here, "../app/account.tsx"), "utf8");
const usersRoute = readFileSync(
  path.join(here, "../../api-server/src/routes/users.ts"),
  "utf8",
);
const eas = readFileSync(path.join(here, "../eas.json"), "utf8");

test("Account offers Delete account with confirm then deleteAccount + signOut", () => {
  assert.match(account, /Delete account/);
  assert.match(account, /DELETE_ACCOUNT_CONFIRM_TITLE/);
  assert.match(account, /Delete your SameWave account\?/);
  assert.match(account, /This permanently deletes your photos, Waves, and sign-in/);
  assert.match(account, /Delete forever/);
  assert.match(account, /Cancel/);
  assert.match(account, /deleteAccount\(\)/);
  assert.match(account, /session\.signOut\(\)/);
  assert.match(account, /Data deletion/);
});

test("API exposes DELETE /users/me for account wipe", () => {
  assert.match(usersRoute, /router\.delete\(\s*"\/users\/me"/);
  assert.match(usersRoute, /deleteUserAccount/);
});

test("preview and production stock-photos flag is false", () => {
  assert.match(
    eas,
    /"preview"[\s\S]*"EXPO_PUBLIC_STOCK_PHOTOS_ENABLED":\s*"false"/,
  );
  assert.match(
    eas,
    /"production"[\s\S]*"EXPO_PUBLIC_STOCK_PHOTOS_ENABLED":\s*"false"/,
  );
  // Development may keep true for internal tooling — do not require false.
});
