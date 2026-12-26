/**
 * Build 95: Clerk Bearer headers on authenticated API calls and 401 refresh
 * on startup / Planet.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  BUILD_95_AUTH_HEADERS_MARKER,
  BUILD_95_CLERK_TOKEN_REFRESH_MARKER,
  createHttpBackend,
} from "../backend/http";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");

function read(rel: string): string {
  return readFileSync(path.join(root, rel), "utf8");
}

test("Build 95 markers and fresh-token boot/resume wiring", () => {
  assert.equal(
    BUILD_95_CLERK_TOKEN_REFRESH_MARKER,
    "samewave-build-95-clerk-token-refresh",
  );
  assert.equal(BUILD_95_AUTH_HEADERS_MARKER, "samewave-build-95-auth-headers");
  const appState = read("state/AppState.tsx");
  assert.match(appState, /waitForBootToken\(getToken\)/);
  assert.match(appState, /getToken\(\{ fresh: true \}\)/);
  assert.match(appState, /refreshPlanetWavesRef\.current/);
  assert.match(read("backend/http.ts"), /getToken\(\{ fresh: true \}\)/);
  assert.match(read("core/rippleRemovedNotice.ts"), /headers\.Authorization = `Bearer \$\{token\}`/);
  assert.match(read("core/rippleRemovedNotice.ts"), /response\.status === 401/);
  assert.match(read("components/RippleRemovedNoticeBanner.tsx"), /session\.status === "signedIn"/);
  assert.match(read("app/\(tabs\)\/waves.tsx"), /refreshRippleRemovedNotice\(getToken\)/);
  assert.match(read("core/moderator.ts"), /getToken\(\{ fresh: true \}\)/);
});

test("HTTP client attaches Bearer token and retries 401 with a fresh Clerk token", async () => {
  const tokens: string[] = [];
  const calls: Array<{ url: string; auth: string | undefined }> = [];
  const backend = createHttpBackend({
    origin: "https://api.example/",
    getToken: async (options) => {
      const token = options?.fresh ? "fresh-token" : "cached-token";
      tokens.push(token);
      return token;
    },
    fetchImpl: (async (input, init) => {
      const headers = (init?.headers ?? {}) as Record<string, string>;
      calls.push({ url: String(input), auth: headers.Authorization });
      if (calls.length === 1) {
        return new Response(JSON.stringify({ error: "authentication required" }), {
          status: 401,
        });
      }
      return new Response(JSON.stringify({ echoes: [] }), { status: 200 });
    }) as typeof fetch,
  });

  const waves = await backend.listPlanetWaves();
  assert.deepEqual(waves, []);
  assert.equal(calls[0]?.auth, "Bearer cached-token");
  assert.equal(calls[1]?.auth, "Bearer fresh-token");
  assert.deepEqual(tokens, ["cached-token", "fresh-token"]);
});

test("missing cached token falls back to a fresh Clerk token before the request", async () => {
  const tokens: Array<boolean> = [];
  const backend = createHttpBackend({
    origin: "https://api.example/",
    getToken: async (options) => {
      tokens.push(options?.fresh === true);
      return options?.fresh ? "fresh-token" : null;
    },
    fetchImpl: (async (_input, init) => {
      const headers = (init?.headers ?? {}) as Record<string, string>;
      assert.equal(headers.Authorization, "Bearer fresh-token");
      return new Response(JSON.stringify({ countryCode: "gb" }), { status: 200 });
    }) as typeof fetch,
  });
  assert.equal(await backend.getCountry(), "GB");
  assert.deepEqual(tokens, [false, true]);
});

test("photoSource retries a missing session with a fresh Clerk token", async () => {
  const backend = createHttpBackend({
    origin: "https://api.example/",
    getToken: async (options) => (options?.fresh ? "fresh-image-token" : null),
    fetchImpl: (async () => new Response("{}", { status: 200 })) as typeof fetch,
  });
  const source = await backend.photoSource("photo-1");
  assert.equal(source.headers?.Authorization, "Bearer fresh-image-token");
});
