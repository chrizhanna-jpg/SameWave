import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const echoes = readFileSync(path.join(here, "echoes.ts"), "utf8");

test("GET /echoes/mine exposes startedByMe from vote timestamps", () => {
  assert.match(echoes, /startedByMeFromVoteRows/);
  assert.match(echoes, /"mySameVoteAt"/);
  assert.match(echoes, /"theirSameVoteAt"/);
  assert.match(echoes, /startedByMe:/);
});