/**
 * Public /terms HTML must prohibit photos and audio recordings that include
 * usernames, social media handles, links, QR codes, or contact information.
 */
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { test } from "node:test";

import express from "express";

import legalRouter, { sendTermsPage } from "./legal";

async function withLegalServer(
  run: (baseUrl: string) => Promise<void>,
): Promise<void> {
  const app = express();
  app.get("/terms", (_req, res) => {
    sendTermsPage(res);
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

function assertUpdatedTermsProhibitedContent(html: string): void {
  assert.match(html, /SameWave/);
  assert.match(html, /Last updated: December 2026/);
  assert.match(html, /Adults only \(18\+\)/);
  assert.match(html, /Your photos and audio recordings/);
  assert.match(
    html,
    /You agree not to upload photos or audio recordings containing:/,
  );
  assert.match(html, /audio recordings/);
  assert.match(html, /usernames/);
  assert.match(html, /social media handles/);
  assert.match(html, /links/);
  assert.match(html, /QR codes/);
  assert.match(html, /contact information/);
  assert.match(html, /photos of other people without their consent/);
  assert.match(html, /sexually explicit material/);
  assert.match(html, /content depicting minors in any sexual context/);
  assert.match(html, /hate speech/);
  assert.match(html, /harassment/);
  assert.match(html, /violence/);
  assert.match(html, /illegal content/);
  assert.match(html, /copyrighted material you do not own/);
  assert.match(html, /scams/);
  assert.match(html, /spam/);
  assert.match(html, /advertising/);
  assert.match(html, /Removing a moment/);
  assert.match(html, /Sharing Wave discoveries/);
  assert.match(html, /Reporting/);
}

test("GET /terms includes prohibited-content rule covering audio, usernames, handles, links, QR codes, and contact information", async () => {
  await withLegalServer(async (baseUrl) => {
    const res = await fetch(`${baseUrl}/terms`);
    assert.equal(res.status, 200);
    assert.match(res.headers.get("content-type") ?? "", /text\/html/);
    const html = await res.text();
    assertUpdatedTermsProhibitedContent(html);
  });
});

test("GET /api/terms returns the same updated prohibited-content rule", async () => {
  await withLegalServer(async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/terms`);
    assert.equal(res.status, 200);
    const html = await res.text();
    assertUpdatedTermsProhibitedContent(html);
  });
});
