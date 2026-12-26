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
