import assert from "node:assert/strict";
import { afterEach, test } from "node:test";

import { analyzePhoto } from "./photoAnalysis";
import { createOpenAIClient, getOpenAIEnv } from "./openaiEnv";

const KEYS = [
  "OPENAI_API_KEY",
  "OPENAI_BASE_URL",
  "AI_INTEGRATIONS_OPENAI_API_KEY",
  "AI_INTEGRATIONS_OPENAI_BASE_URL",
] as const;

const saved: Partial<Record<(typeof KEYS)[number], string | undefined>> = {};

function rememberEnv(): void {
  for (const key of KEYS) saved[key] = process.env[key];
}

function restoreEnv(): void {
  for (const key of KEYS) {
    const value = saved[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
}

afterEach(() => {
  restoreEnv();
});

test("photoAnalysis returns empty labels when OPENAI_API_KEY is unset", async () => {
  rememberEnv();
  for (const key of KEYS) delete process.env[key];

  assert.equal(getOpenAIEnv().apiKey, "");
  assert.equal(createOpenAIClient(), null);

  const labels = await analyzePhoto({
    base64: "YQ==",
    mimeType: "image/jpeg",
  });
  assert.deepEqual(labels, { theme: "", tags: [], shapes: [], subjects: [] });
});
