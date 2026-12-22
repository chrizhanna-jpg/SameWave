import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const appSource = readFileSync(path.join(here, "../app.ts"), "utf8");
const routesIndex = readFileSync(path.join(here, "index.ts"), "utf8");
const photoAnalysis = readFileSync(path.join(here, "../lib/photoAnalysis.ts"), "utf8");

test("legacy POST /api/analyze-photo route is not mounted", () => {
  assert.equal(existsSync(path.join(here, "analyze.ts")), false);
  assert.doesNotMatch(appSource, /analyze-photo/);
  assert.doesNotMatch(appSource, /analyzeRouter/);
  assert.doesNotMatch(appSource, /routes\/analyze/);
  assert.doesNotMatch(routesIndex, /analyze/);
});

test("upload labeling still degrades when OPENAI_API_KEY is empty", () => {
  assert.match(photoAnalysis, /createOpenAIClient/);
  assert.match(photoAnalysis, /if \(!ai\)/);
  assert.match(photoAnalysis, /return \{ theme: "", tags: \[\], shapes: \[\], subjects: \[\] \}/);
});
