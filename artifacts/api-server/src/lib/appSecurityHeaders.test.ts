import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const appSource = readFileSync(path.join(here, "../app.ts"), "utf8");

test("API sets helmet with CSP off and trusts one proxy hop", () => {
  assert.match(appSource, /import helmet from "helmet"/);
  assert.match(appSource, /app\.set\("trust proxy", 1\)/);
  assert.match(appSource, /contentSecurityPolicy:\s*false/);
  assert.match(appSource, /helmet\(/);
});
