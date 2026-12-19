import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const echoes = readFileSync(path.join(here, "echoes.ts"), "utf8");
const appSource = readFileSync(path.join(here, "../app.ts"), "utf8");

test("GET /echoes/theme/:theme requires auth and active photos only", () => {
  assert.match(echoes, /router\.get\("\/echoes\/theme\/:theme"/);
  const themeBlock = echoes.slice(
    echoes.indexOf('router.get("/echoes/theme/:theme"'),
    echoes.indexOf('router.get("/echoes/recent-waves"'),
  );
  assert.match(themeBlock, /authentication required/);
  assert.match(themeBlock, /pl0\.status = 'active'/);
  assert.match(themeBlock, /expires_at IS NULL OR pl0\.expires_at > now\(\)/);
});

test("legacy analyze-photo route is not mounted", () => {
  assert.doesNotMatch(appSource, /analyze-photo/);
  assert.doesNotMatch(appSource, /analyzeRouter/);
});