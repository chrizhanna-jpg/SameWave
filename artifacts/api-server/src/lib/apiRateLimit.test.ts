import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));

test("app.ts mounts express-rate-limit after trust proxy and helmet", () => {
  const appSource = readFileSync(path.join(here, "../app.ts"), "utf8");
  assert.match(appSource, /apiRateLimitMiddleware/);
  assert.match(appSource, /app\.set\("trust proxy", 1\)/);
  assert.match(appSource, /helmet\(/);
  const limitSource = readFileSync(path.join(here, "apiRateLimit.ts"), "utf8");
  assert.match(limitSource, /express-rate-limit/);
  assert.match(limitSource, /standardHeaders:\s*true/);
  assert.match(limitSource, /legacyHeaders:\s*false/);
  assert.match(limitSource, /\/api\/health/);
  assert.match(limitSource, /\/api\/public\/app-config/);
  assert.match(limitSource, /RATE_LIMIT_ADMIN_MAX/);
  assert.match(limitSource, /isAdminDashboardPath/);
  assert.match(limitSource, /isModerationLoginPath/);
});

test("health stays exempt and API routes return JSON 429 after the limit", async () => {
  process.env.DATABASE_URL ??=
    "postgresql://samesame:samesame_dev@127.0.0.1:5432/samesame";
  process.env.RATE_LIMIT_MAX = "2";
  process.env.RATE_LIMIT_WINDOW_MS = "60000";

  const { rebuildApiRateLimitersForTests } = await import("./apiRateLimit");
  rebuildApiRateLimitersForTests();
  const { default: app } = await import("../app");

  const server = createServer(app);
  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve());
  });
  const address = server.address();
  if (!address || typeof address === "string") {
    server.close();
    throw new Error("rate-limit test server did not bind");
  }
  const base = `http://127.0.0.1:${address.port}`;
  try {
    for (let i = 0; i < 5; i += 1) {
      const health = await fetch(`${base}/api/health`);
      assert.equal(health.status, 200);
    }
    const first = await fetch(`${base}/api/users/me`);
    const second = await fetch(`${base}/api/users/me`);
    const third = await fetch(`${base}/api/users/me`);
    assert.equal(first.status, 401);
    assert.equal(second.status, 401);
    assert.equal(third.status, 429);
    assert.deepEqual(await third.json(), { error: "too many requests" });
    assert.ok(third.headers.get("ratelimit-limit") || third.headers.get("RateLimit-Limit"));
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
    delete process.env.RATE_LIMIT_MAX;
    delete process.env.RATE_LIMIT_WINDOW_MS;
    rebuildApiRateLimitersForTests();
  }
});

test("dashboard /api/admin refreshes stay under a generous limit while login stays strict", async () => {
  process.env.DATABASE_URL ??=
    "postgresql://samesame:samesame_dev@127.0.0.1:5432/samesame";
  delete process.env.RATE_LIMIT_MAX;
  process.env.RATE_LIMIT_WINDOW_MS = "60000";
  process.env.RATE_LIMIT_MODERATION_MAX = "2";
  process.env.RATE_LIMIT_ADMIN_MAX = "2000";

  const { rebuildApiRateLimitersForTests } = await import("./apiRateLimit");
  rebuildApiRateLimitersForTests();
  const { default: app } = await import("../app");

  const server = createServer(app);
  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve());
  });
  const address = server.address();
  if (!address || typeof address === "string") {
    server.close();
    throw new Error("admin rate-limit test server did not bind");
  }
  const base = `http://127.0.0.1:${address.port}`;
  try {
    for (let i = 0; i < 40; i += 1) {
      const reported = await fetch(`${base}/api/admin/reported-photos`);
      const removed = await fetch(`${base}/api/admin/removed-photos`);
      const thumb = await fetch(`${base}/api/admin/reported-photos/missing-id/thumb`);
      assert.notEqual(reported.status, 429, `reported refresh ${i} should not 429`);
      assert.notEqual(removed.status, 429, `removed refresh ${i} should not 429`);
      assert.notEqual(thumb.status, 429, `thumb refresh ${i} should not 429`);
    }

    const login1 = await fetch(`${base}/api/moderation/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "nobody", password: "wrong" }),
    });
    const login2 = await fetch(`${base}/api/moderation/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "nobody", password: "wrong" }),
    });
    const login3 = await fetch(`${base}/api/moderation/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "nobody", password: "wrong" }),
    });
    assert.notEqual(login1.status, 429);
    assert.notEqual(login2.status, 429);
    assert.equal(login3.status, 429);
    assert.deepEqual(await login3.json(), { error: "too many requests" });
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
    delete process.env.RATE_LIMIT_WINDOW_MS;
    delete process.env.RATE_LIMIT_MODERATION_MAX;
    delete process.env.RATE_LIMIT_ADMIN_MAX;
    rebuildApiRateLimitersForTests();
  }
});
