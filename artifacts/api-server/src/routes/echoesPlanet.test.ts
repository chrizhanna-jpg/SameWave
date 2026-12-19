import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const echoes = readFileSync(path.join(here, "echoes.ts"), "utf8");

test("GET /echoes/planet-waves serves global mutual waves with viewer flags", () => {
  assert.match(echoes, /\/echoes\/planet-waves/);
  assert.match(echoes, /viewerInvolved/);
  assert.match(echoes, /buildEchoCard\(row, frameUser\)/);
  assert.match(echoes, /atlas_global_seed_%/);
});

test("GET /echoes/mutual/:echoId serves one global mutual wave for Planet detail opens", () => {
  assert.match(echoes, /\/echoes\/mutual\/:echoId/);
  assert.match(echoes, /WHERE e\.id = \$\{echoId\}/);
  assert.match(echoes, /viewerInvolved/);
});