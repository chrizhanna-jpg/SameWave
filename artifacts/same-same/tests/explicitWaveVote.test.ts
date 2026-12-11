import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { createHttpBackend } from "../backend/http";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const match = readFileSync(path.join(root, "app/match.tsx"), "utf8");
const httpSrc = readFileSync(path.join(root, "backend/http.ts"), "utf8");

test("offerResultFromVote maps incoming_ripple with echoId", async () => {
  type Call = { method: string; url: string; body?: unknown };
  const calls: Call[] = [];
  const backend = createHttpBackend({
    origin: "https://api.example",
    getToken: async () => "t",
    fetchImpl: async (input, init) => {
      calls.push({
        method: init?.method ?? "GET",
        url: String(input),
        body: init?.body ? JSON.parse(String(init.body)) : undefined,
      });
      return new Response(
        JSON.stringify({
          ok: true,
          echo: "incoming_ripple",
          echoId: "echo-in-1",
        }),
        { status: 200 },
      );
    },
  });
  const result = await backend.offer("mine-1", "theirs-9");
  assert.deepEqual(result, { kind: "incoming_ripple", echoId: "echo-in-1" });
  assert.deepEqual(calls[0]?.body, { verdict: "same", voterPhotoId: "mine-1" });
});

test("legacy mutual on vote maps to skipped (no phantom Wave)", async () => {
  const backend = createHttpBackend({
    origin: "https://api.example",
    getToken: async () => "t",
    fetchImpl: async () =>
      new Response(JSON.stringify({ ok: true, echo: "mutual" }), { status: 200 }),
  });
  assert.equal(await backend.offer("mine-1", "theirs-9"), "skipped");
});

test("Match shows Wave back prompt for incoming ripple", () => {
  assert.match(match, /They already rippled this pair/);
  assert.match(match, /Wave back\?/);
  assert.match(match, /incoming_ripple/);
  assert.match(match, /respondToOffer\(incomingEchoId, "same"\)/);
});

test("http offer always sends voterPhotoId on same votes", () => {
  assert.match(httpSrc, /verdict: "same", voterPhotoId: myPhotoId/);
});