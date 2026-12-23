/**
 * Public /privacy HTML must describe SameWave as 18+ and drop the old Echo copy.
 */
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { test } from "node:test";

import express from "express";

import legalRouter, { sendPrivacyPage } from "./legal";

async function withLegalServer(
  run: (baseUrl: string) => Promise<void>,
): Promise<void> {
  const app = express();
  app.get("/privacy", (_req, res) => {
    sendPrivacyPage(res);
  });
  app.use("/api", legalRouter);
  const server = createServer(app);
  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve());
  });
  const address = server.address();
  if (!address || typeof address === "string") {
    server.close();
    throw new Error("legal test server did not bind a TCP port");
  }
  try {
    await run(`http://127.0.0.1:${address.port}`);
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  }
}

function assertCurrentPrivacyHtml(html: string): void {
  assert.match(html, /SameWave/);
  assert.match(html, /18/);
  assert.match(html, /Last updated: December 2026/);
  assert.match(html, /strictly for users aged 18 and over/);
  assert.match(html, /samewaveripple@gmail.com/);
  assert.match(html, /Clerk/);
  assert.doesNotMatch(html, /Echo/);
  assert.doesNotMatch(html, /under 13/i);
}

test("GET /privacy returns 200 SameWave 18+ HTML without stale Echo copy", async () => {
  await withLegalServer(async (baseUrl) => {
    const res = await fetch(`${baseUrl}/privacy`);
    assert.equal(res.status, 200);
    assert.match(res.headers.get("content-type") ?? "", /text\/html/);
    const html = await res.text();
    assertCurrentPrivacyHtml(html);
  });
});

test("GET /api/privacy returns the same 18+ SameWave policy", async () => {
  await withLegalServer(async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/privacy`);
    assert.equal(res.status, 200);
    const html = await res.text();
    assertCurrentPrivacyHtml(html);
  });
});
