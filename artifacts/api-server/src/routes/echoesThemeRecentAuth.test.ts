import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const echoes = readFileSync(path.join(here, "echoes.ts"), "utf8");

test("theme and recent-waves require Clerk auth and photo-hygiene filters", () => {
  const themeAt = echoes.indexOf('router.get("/echoes/theme/:theme"');
  const recentAt = echoes.indexOf('router.get("/echoes/recent-waves"');
  const planetAt = echoes.indexOf('router.get("/echoes/planet-waves"');
  assert.ok(themeAt >= 0 && recentAt > themeAt && planetAt > recentAt);
  const themeBlock = echoes.slice(themeAt, recentAt);
  const recentBlock = echoes.slice(recentAt, planetAt);
  assert.match(themeBlock, /resolveUserFromRequest/);
  assert.match(themeBlock, /authentication required/);
  assert.match(themeBlock, /activePhotoSql\("pl"\)/);
  assert.match(themeBlock, /activePhotoSql\("ph"\)/);
  assert.match(recentBlock, /resolveUserFromRequest/);
  assert.match(recentBlock, /authentication required/);
  assert.match(recentBlock, /activePhotoSql\("pl"\)/);
  assert.match(recentBlock, /activePhotoSql\("ph"\)/);
});

test("GET /echoes/theme and /echoes/recent-waves return 401 without a Clerk token", async () => {
  process.env.DATABASE_URL ??=
    "postgresql://samesame:samesame_dev@127.0.0.1:5432/samesame";
  delete process.env.RATE_LIMIT_MAX;
  const { rebuildApiRateLimitersForTests } = await import("../lib/apiRateLimit");
  rebuildApiRateLimitersForTests();
  const { default: app } = await import("../app");
  const server = createServer(app);
  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve());
  });
  const address = server.address();
  if (!address || typeof address === "string") {
    server.close();
    throw new Error("echoes auth test server did not bind");
  }
  const base = `http://127.0.0.1:${address.port}`;
  try {
    const theme = await fetch(`${base}/api/echoes/theme/coffee`);
    const recent = await fetch(`${base}/api/echoes/recent-waves`);
    assert.equal(theme.status, 401);
    assert.deepEqual(await theme.json(), { error: "authentication required" });
    assert.equal(recent.status, 401);
    assert.deepEqual(await recent.json(), { error: "authentication required" });
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  }
});
