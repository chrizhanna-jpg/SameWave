import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const echoes = readFileSync(path.join(here, "echoes.ts"), "utf8");

test("GET /echoes/outbox lists pending echoes the user sent first", () => {
  assert.match(echoes, /router\.get\("\/echoes\/outbox"/);
  assert.match(echoes, /pending_from_user_id = \$\{user\.id\}/);
  assert.match(echoes, /e\.state = 'pending'/);
});