import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { matchBonuses } from "../core/bonuses";
import { clearGetJsonCache, createHttpBackend } from "../backend/http";
import { createSampleBackend, SAMPLE_TRAVEL_MS } from "../backend/sample";
import { BackendError, type RippleUpload } from "../backend/types";

const PIXELS = "A".repeat(200);
const DATA_URI = `data:image/jpeg;base64,${PIXELS}`;

interface Call {
  method: string;
  url: string;
  headers: Record<string, string>;
  body: unknown;
}

function mockResponse(status: number, body?: unknown): Response {
  if (status === 204) {
    return new Response(null, { status: 204 });
  }
  if (body === undefined) {
    return {
      status,
      ok: status >= 200 && status < 300,
      json: async () => ({}),
    } as Response;
  }
  return new Response(JSON.stringify(body), { status });
}

function fakeServer(
  respond: (call: Call, attempt: number) => { status: number; body?: unknown } | Error,
) {
  const calls: Call[] = [];
  const tokens: string[] = [];
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const call: Call = {
      method: init?.method ?? "GET",
      url: String(input),
      headers: (init?.headers ?? {}) as Record<string, string>,
      body: typeof init?.body === "string" ? JSON.parse(init.body) : undefined,
    };
    calls.push(call);
    const result = respond(call, calls.length);
    if (result instanceof Error) throw result;
    return mockResponse(result.status, result.body);
  }) as typeof fetch;
  const backend = createHttpBackend({
    origin: "https://api.example/",
    fetchImpl,
    getToken: async (options) => {
      const token = options?.fresh ? "fresh-token" : "cached-token";
      tokens.push(token);
      return token;
    },
    getDeviceId: async () => "legacy-device-1",
  });
  return { backend, calls, tokens };
}

const upload: RippleUpload = {
  displayBase64: "DISPLAY",
  previewBase64: "PREVIEW",
  countryCode: "GB",
  captureCountryCode: null,
  captureCountrySource: "fallback",
  capturedAt: "2026-11-01T10:00:00.000Z",
  emotion: "calm",
  song: "calm",
  topic: "nature",
  recording: null,
  localUri: "file:///photo.jpg",
};

test("sync getAccountId (AppState ref) does not break once() — fetch runs for POST and GET", async () => {
  clearGetJsonCache();
  const calls: Call[] = [];
  const accountIdRef = { current: "user_abc" as string | null };
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({
      method: init?.method ?? "GET",
      url: String(input),
      headers: (init?.headers ?? {}) as Record<string, string>,
      body: typeof init?.body === "string" ? JSON.parse(init.body) : undefined,
    });
    const url = String(input);
    if (init?.method === "POST" && url.endsWith("/api/photos")) {
      return mockResponse(201, {
        id: "p-sync",
        theme: "nature",
        tags: [],
        subjects: [],
      });
    }
    if (url.includes("/users/me")) {
      return mockResponse(200, { countryCode: "gb" });
    }
    return mockResponse(404, { error: "unexpected" });
  }) as typeof fetch;

  const http = createHttpBackend({
    origin: "https://api.example/",
    fetchImpl,
    getToken: async () => "cached-token",
    /** Same shape as AppState: synchronous read from a ref. */
    getAccountId: () => accountIdRef.current,
  });

  const sent = await http.sendRipple(upload);
  assert.equal(sent.photoId, "p-sync");
  assert.equal(await http.getCountry(), "GB");
  assert.ok(calls.some((c) => c.method === "POST" && c.url.endsWith("/api/photos")));
  assert.ok(calls.some((c) => c.method === "GET" && c.url.includes("/users/me")));
});

test("sending a Ripple posts the photo in the shape the server stores", async () => {
  const { backend, calls } = fakeServer(() => ({
    status: 201,
    body: { id: "p1", theme: "coffee", tags: ["morning"], subjects: ["cup"], musicGenre: "calm" },
  }));
  const sent = await backend.sendRipple(upload);
  assert.deepEqual(sent, { photoId: "p1", theme: "coffee", tags: ["morning"], subjects: ["cup"] });
  const call = calls[0]!;
  assert.equal(call.method, "POST");
  assert.equal(call.url, "https://api.example/api/photos");
  assert.equal(call.headers.Authorization, "Bearer cached-token");
  assert.equal(call.headers["X-Device-Id"], "legacy-device-1");
  assert.deepEqual(call.body, {
    imageBase64: "DISPLAY",
    mimeType: "image/jpeg",
    displayBase64: "DISPLAY",
    deckPreviewBase64: "PREVIEW",
    countryCode: "GB",
    captureCountrySource: "fallback",
    capturedAt: "2026-11-01T10:00:00.000Z",
    emotion: "calm",
    musicGenre: "calm",
    theme: "nature",
  });
});

test("candidates map server emotion, never musicGenre as feeling", async () => {
  const { backend } = fakeServer(() => ({
    status: 200,
    body: {
      photos: [
        {
          id: "c1",
          uri: "/api/photos/c1/image",
          score: 10,
          theme: "coffee",
          emotion: "joy",
          musicGenre: "chilling",
          createdAt: "2026-10-01T00:00:00Z",
        },
        {
          id: "c2",
          uri: "/api/photos/c2/image",
          score: 4,
          theme: "beach",
          musicGenre: "calm",
          createdAt: "2026-10-02T00:00:00Z",
        },
      ],
    },
  }));
  const rows = await backend.findCandidates({
    theme: "coffee",
    tags: [],
    subjects: [],
    emotion: "joy",
    limit: 10,
    excludeIds: [],
  });
  assert.equal(rows[0]?.emotion, "joy");
  assert.equal(rows[0]?.theme, "coffee");
  // Missing emotion → null (do not use musicGenre).
  assert.equal(rows[1]?.emotion, null);
});

test("a failed upload is reported, never swallowed, and never sent twice", async () => {
  const { backend, calls } = fakeServer(() => ({ status: 500, body: { error: "upload failed" } }));
  await assert.rejects(backend.sendRipple(upload), (error: unknown) => {
    assert.ok(error instanceof BackendError);
    assert.equal(error.kind, "server");
    return true;
  });
  assert.equal(calls.length, 1);
});

test("GET responses use cache-bypass headers and 304 handling", () => {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const http = readFileSync(path.join(here, "../backend/http.ts"), "utf8");
  assert.match(http, /getJsonCache/);
  assert.match(http, /response\.status === 304/);
  assert.match(http, /cache: "no-store"/);
  assert.match(http, /getAccountId/);
  assert.match(http, /skipGetJsonCache/);
  assert.match(http, /\/photos\/mine/);
});

test("GET JSON cache is scoped per account and /photos/mine never replays 304 bodies", async () => {
  clearGetJsonCache();
  let accountId: string | null = "user-a";
  const calls: Call[] = [];
  let mineHits = 0;

  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push({
      method: init?.method ?? "GET",
      url,
      headers: (init?.headers ?? {}) as Record<string, string>,
      body: undefined,
    });
    if (url.includes("/photos/mine")) {
      mineHits += 1;
      if (url.includes("_=") || mineHits === 1) {
        return mockResponse(200, { photos: [] });
      }
      return mockResponse(304);
    }
    if (url.includes("/users/me")) {
      if (accountId === "user-a" && !url.includes("_=")) {
        return mockResponse(200, { countryCode: "gb" });
      }
      if (accountId === "user-b") {
        return mockResponse(200, { countryCode: "us" });
      }
      return mockResponse(304);
    }
    return mockResponse(404, { error: "missing" });
  }) as typeof fetch;

  const http = createHttpBackend({
    origin: "https://api.example/",
    fetchImpl,
    getToken: async () => "token",
    getAccountId: async () => accountId,
  });

  await http.listPastMoments();
  await http.listPastMoments();
  assert.ok(
    calls.some((c) => c.url.includes("/photos/mine") && c.url.includes("_=")),
    "second /photos/mine after 304 must cache-bust",
  );

  clearGetJsonCache();
  accountId = "user-a";
  assert.equal(await http.getCountry(), "GB");

  accountId = "user-b";
  assert.equal(await http.getCountry(), "US");
});

test("clearGetJsonCache drops cached GET bodies", async () => {
  clearGetJsonCache();
  let hits = 0;
  const fetchImpl = (async (input: RequestInfo | URL) => {
    const url = String(input);
    hits += 1;
    if (url.includes("_=") || hits === 1) {
      return mockResponse(200, { countryCode: "de" });
    }
    return mockResponse(304);
  }) as typeof fetch;
  const http = createHttpBackend({
    origin: "https://api.example/",
    fetchImpl,
    getToken: async () => "token",
    getAccountId: async () => "user-a",
  });
  assert.equal(await http.getCountry(), "DE");
  clearGetJsonCache();
  assert.equal(await http.getCountry(), "DE");
  assert.ok(hits >= 3);
});

test("an expired session token is refreshed once and the request repeated", async () => {
  const { backend, calls, tokens } = fakeServer((_call, attempt) =>
    attempt === 1 ? { status: 401, body: { error: "authentication required" } } : { status: 200, body: { countryCode: "gb" } },
  );
  assert.equal(await backend.getCountry(), "GB");
  assert.equal(calls.length, 2);
  assert.deepEqual(tokens, ["cached-token", "fresh-token"]);
  assert.equal(calls[1]!.headers.Authorization, "Bearer fresh-token");
});

test("a session the server keeps refusing surfaces as signed out", async () => {
  const { backend } = fakeServer(() => ({ status: 401, body: { error: "authentication required" } }));
  await assert.rejects(backend.listWaves(), (error: unknown) => {
    assert.ok(error instanceof BackendError);
    assert.equal(error.kind, "signed-out");
    return true;
  });
});

test("reads are retried once when the server is asleep, then reported", async () => {
  const asleep = fakeServer((_call, attempt) =>
    attempt === 1 ? new TypeError("Network request failed") : { status: 200, body: { echoes: [] } },
  );
  assert.deepEqual(await asleep.backend.listWaves(), []);
  assert.equal(asleep.calls.length, 2);

  const down = fakeServer(() => new TypeError("Network request failed"));
  await assert.rejects(down.backend.listWaves(), (error: unknown) => {
    assert.ok(error instanceof BackendError);
    assert.equal(error.kind, "unreachable");
    return true;
  });
  assert.equal(down.calls.length, 2);
});

test("Waves come back with my photo and theirs, and capture country wins", async () => {
  const { backend } = fakeServer(() => ({
    status: 200,
    body: {
      echoes: [
        {
          id: 42,
          state: "mutual",
          createdAt: "2026-10-01T00:00:00.000Z",
          mutualAt: "2026-10-02T08:00:00.000Z",
          mine: {
            id: "mine-1",
            uri: DATA_URI,
            countryCode: "GB",
            captureCountryCode: "fr",
            capturedAt: "2026-10-01T09:00:00.000Z",
            createdAt: "2026-10-01T10:00:00.000Z",
          },
          theirs: {
            id: "theirs-1",
            uri: "data:null;base64,null",
            countryCode: null,
            captureCountryCode: null,
            capturedAt: null,
            createdAt: "2026-10-01T12:00:00.000Z",
          },
        },
        { id: "broken", mine: null, theirs: null },
      ],
    },
  }));
  const waves = await backend.listWaves();
  assert.equal(waves.length, 1);
  assert.deepEqual(waves[0], {
    id: "42",
    formedAt: "2026-10-02T08:00:00.000Z",
    mine: {
      photoId: "mine-1",
      uri: DATA_URI,
      countryCode: "FR",
      captureCountryCode: "FR",
      countrySource: "fallback",
      takenAt: "2026-10-01T09:00:00.000Z",
      theme: null,
      emotion: null,
    },
    theirs: {
      photoId: "theirs-1",
      uri: null,
      countryCode: null,
      captureCountryCode: null,
      countrySource: "fallback",
      takenAt: "2026-10-01T12:00:00.000Z",
      theme: null,
      emotion: null,
    },
    startedByMe: null,
  });
});

test("missing captureCountrySource from the server is treated as fallback", async () => {
  const { backend } = fakeServer(() => ({
    status: 200,
    body: {
      echoes: [
        {
          id: "home-only",
          state: "mutual",
          mutualAt: "2026-10-02T08:00:00.000Z",
          mine: {
            id: "mine-home",
            uri: DATA_URI,
            countryCode: "GB",
            captureCountryCode: null,
            capturedAt: "2026-10-01T09:00:00.000Z",
          },
          theirs: {
            id: "theirs-home",
            uri: DATA_URI,
            countryCode: "FR",
            captureCountryCode: "fr",
            captureCountrySource: "gps",
            capturedAt: "2026-10-01T12:00:00.000Z",
          },
        },
      ],
    },
  }));
  const waves = await backend.listWaves();
  assert.equal(waves[0]?.mine.countryCode, "GB");
  assert.equal(waves[0]?.mine.captureCountryCode, null);
  assert.equal(waves[0]?.mine.countrySource, "fallback");
  assert.equal(waves[0]?.theirs.countryCode, "FR");
  assert.equal(waves[0]?.theirs.captureCountryCode, "FR");
  assert.equal(waves[0]?.theirs.countrySource, "gps");
});

test("looking for matches sends emotion separately from musicGenre", async () => {
  const { backend, calls } = fakeServer(() => ({
    status: 200,
    body: {
      photos: [
        {
          id: "a",
          uri: "/api/photos/a/image",
          score: 23,
          createdAt: "2026-10-01T00:00:00Z",
          previewUri: "data:image/jpeg;base64,prev",
        },
        { id: "s", uri: "https://images.unsplash.com/photo-1?w=960", score: "31" },
        { uri: "/api/photos/missing-id/image" },
      ],
    },
  }));
  const found = await backend.findCandidates({
    theme: "coffee",
    tags: ["morning", "cozy"],
    subjects: ["cup"],
    emotion: "calm",
    musicGenre: "chilling",
    limit: 50,
    excludeIds: ["x1", "x2"],
  });
  assert.deepEqual(found.map((c) => [c.id, c.score]), [["a", 23], ["s", 31]]);
  assert.equal(found[0]?.previewUri, "data:image/jpeg;base64,prev");
  const url = new URL(calls[0]!.url);
  assert.equal(url.pathname, "/api/photos/candidates");
  assert.equal(url.searchParams.get("theme"), "coffee");
  assert.equal(url.searchParams.get("tags"), "morning,cozy");
  assert.equal(url.searchParams.get("subjects"), "cup");
  assert.equal(url.searchParams.get("excludeIds"), "x1,x2");
  assert.equal(url.searchParams.get("emotion"), "calm");
  assert.equal(url.searchParams.get("musicGenre"), "chilling");
  assert.equal(calls[0]!.headers?.["X-SameWave-Direct-Images"], "1");
});

test("an offer is a 'same' vote made on behalf of my photo", async () => {
  const { backend, calls } = fakeServer((call) => ({
    status: 200,
    body: { ok: true, echo: call.url.endsWith("/photos/first/vote") ? "pending" : "mutual" },
  }));
  assert.equal(await backend.offer("mine-1", "first"), "waiting");
  assert.equal(await backend.offer("mine-1", "second"), "wave");
  assert.deepEqual(calls[0]!.body, { verdict: "same", voterPhotoId: "mine-1" });
});

test("a pass is a different vote and may include the voter Ripple id", async () => {
  const { backend, calls } = fakeServer(() => ({
    status: 200,
    body: { ok: true },
  }));
  await backend.pass("theirs-3");
  assert.equal(calls[0]!.url, "https://api.example/api/photos/theirs-3/vote");
  assert.deepEqual(calls[0]!.body, { verdict: "different" });
  await backend.pass("theirs-4", "mine-1");
  assert.deepEqual(calls[1]!.body, { verdict: "different", voterPhotoId: "mine-1" });
});

test("mutual Waves map startedByMe from /echoes/mine", async () => {
  const { backend } = fakeServer((call) =>
    call.method === "GET" && call.url.includes("/echoes/mine")
      ? {
          status: 200,
          body: {
            echoes: [
              {
                id: "mut-1",
                state: "mutual",
                mutualAt: "2026-10-05T00:00:00Z",
                startedByMe: false,
                mine: { id: "mine-1", uri: "https://mine" },
                theirs: { id: "theirs-1", uri: "https://theirs" },
              },
            ],
          },
        }
      : { status: 200, body: { echoes: [] } },
  );
  const list = await backend.listWaves();
  assert.equal(list[0]?.startedByMe, false);
});

test("outgoing sent Ripples are read from /echoes/outbox", async () => {
  const { backend, calls } = fakeServer((call) =>
    call.method === "GET" && call.url.includes("/echoes/outbox")
      ? {
          status: 200,
          body: {
            echoes: [
              {
                id: "out-1",
                createdAt: "2026-10-04T00:00:00Z",
                mine: { id: "mine-2", uri: "https://mine" },
                theirs: { id: "theirs-2", uri: "https://theirs", theme: "coffee" },
              },
            ],
          },
        }
      : { status: 200, body: { echoes: [] } },
  );
  const sent = await backend.listSentRipples();
  assert.equal(calls[0]!.url, "https://api.example/api/echoes/outbox");
  assert.deepEqual(sent, [
    {
      id: "out-1",
      myPhotoId: "mine-2",
      theirPhotoId: "theirs-2",
      sentAt: "2026-10-04T00:00:00.000Z",
      myUri: "https://mine",
      theirUri: "https://theirs",
      theirEmotion: null,
      theirTopic: "coffee",
    },
  ]);
});

test("incoming offers are read from the inbox and accepted with 'same'", async () => {
  const { backend, calls } = fakeServer((call) =>
    call.method === "GET"
      ? {
          status: 200,
          body: {
            echoes: [
              {
                id: "e9",
                createdAt: "2026-10-03T00:00:00Z",
                mine: { id: "mine-1" },
                theirs: { id: "theirs-9" },
              },
            ],
          },
        }
      : { status: 200, body: { ok: true, state: "mutual" } },
  );
  const offers = await backend.listOffers();
  assert.deepEqual(offers, [
    {
      id: "e9",
      myPhotoId: "mine-1",
      theirPhotoId: "theirs-9",
      createdAt: "2026-10-03T00:00:00.000Z",
      myUri: null,
      theirUri: null,
      theirEmotion: null,
      theirTopic: null,
      theirCountryCode: null,
    },
  ]);
  await backend.acceptOffer("e9");
  assert.equal(calls[1]!.url, "https://api.example/api/echoes/e9/respond");
  assert.deepEqual(calls[1]!.body, { verdict: "same" });
});

test("dismissing an offer posts verdict different", async () => {
  const { backend, calls } = fakeServer(() => ({
    status: 200,
    body: { ok: true, state: "declined" },
  }));
  await backend.dismissOffer("e9");
  assert.equal(calls[0]!.url, "https://api.example/api/echoes/e9/respond");
  assert.deepEqual(calls[0]!.body, { verdict: "different" });
});

test("a Wave's feelings are read with my photo first", async () => {
  const { backend, calls } = fakeServer(() => ({
    status: 200,
    body: {
      a: {
        id: "mine-1",
        emotion: "hope",
        theme: "coffee",
        musicGenre: "calm",
        customAudioBase64: null,
        customAudioMime: null,
      },
      b: {
        id: "theirs-1",
        emotion: "joy",
        theme: "beach",
        musicGenre: "chilling",
        customAudioBase64: "QUJD",
        customAudioMime: "audio/mp4",
      },
    },
  }));
  const detail = await backend.getWaveDetail({
    id: "w",
    formedAt: null,
    mine: { photoId: "mine-1", uri: null, countryCode: null, takenAt: null },
    theirs: { photoId: "theirs-1", uri: null, countryCode: null, takenAt: null },
  });
  assert.equal(calls[0]!.url, "https://api.example/api/echoes/pair?a=mine-1&b=theirs-1");
  assert.deepEqual(detail, {
    mine: { vibe: "calm", recordingUri: null, emotion: "hope", topic: "coffee" },
    theirs: {
      vibe: "chilling",
      recordingUri: "data:audio/mp4;base64,QUJD",
      emotion: "joy",
      topic: "beach",
    },
  });
});

test("wave detail does not treat musicGenre as emotion when emotion is missing", async () => {
  const { backend } = fakeServer(() => ({
    status: 200,
    body: {
      a: { id: "mine-1", musicGenre: "calm", theme: "nature" },
      b: { id: "theirs-1", musicGenre: "joy" },
    },
  }));
  const detail = await backend.getWaveDetail({
    id: "w",
    formedAt: null,
    mine: { photoId: "mine-1", uri: null, countryCode: null, takenAt: null },
    theirs: { photoId: "theirs-1", uri: null, countryCode: null, takenAt: null },
  });
  assert.equal(detail.mine.vibe, "calm");
  assert.equal(detail.mine.emotion, null);
  assert.equal(detail.mine.topic, "nature");
  assert.equal(detail.theirs.vibe, "joy");
  assert.equal(detail.theirs.emotion, null);
});

function memoryStore() {
  let value: string | null = null;
  return {
    read: async () => value,
    write: async (next: string) => {
      value = next;
    },
  };
}

test("sample mode seeds a Wave for every bonus level", async () => {
  const sample = createSampleBackend(memoryStore(), () => Date.parse("2026-11-21T09:00:00Z"));
  const headlines = (await sample.listWaves()).map(
    (w) =>
      matchBonuses(
        { takenAt: w.mine.takenAt, countryCode: w.mine.countryCode },
        { takenAt: w.theirs.takenAt, countryCode: w.theirs.countryCode },
      ).headline,
  );
  for (const expected of [
    "Same hour, same country",
    "Same day, same continent",
    "Same week",
    "Same month, same country",
    "Same continent",
    "Same day, same country",
    "Same hour",
    null,
  ]) {
    assert.ok(headlines.includes(expected), String(expected));
  }
});

test("sample mode has several Waves inside one country", async () => {
  const sample = createSampleBackend(memoryStore());
  const waves = await sample.listWaves();
  const sameCountry = waves.filter(
    (w) => w.mine.countryCode === "GB" && w.theirs.countryCode === "GB",
  );
  assert.ok(sameCountry.length >= 3);
});

test("a sample Ripple is answered by a Wave after it has travelled", async () => {
  let now = Date.parse("2026-11-21T09:00:00Z");
  const store = memoryStore();
  const sample = createSampleBackend(store, () => now);
  const before = (await sample.listWaves()).length;
  const sent = await sample.sendRipple(upload);

  assert.equal((await sample.listWaves()).length, before);
  now += SAMPLE_TRAVEL_MS;
  const waves = await sample.listWaves();
  assert.equal(waves.length, before + 1);
  assert.equal(waves[0]?.mine.photoId, sent.photoId);
  assert.equal(waves[0]?.mine.uri, "file:///photo.jpg");

  // It survives a restart of the app.
  const reopened = createSampleBackend(store, () => now);
  assert.equal((await reopened.listWaves()).length, before + 1);
  const detail = await reopened.getWaveDetail(waves[0]!);
  assert.equal(detail.mine.vibe, "calm");
  assert.equal(detail.mine.emotion, "calm");
  assert.equal(detail.mine.topic, "nature");
  // Their sample answer has a clip vibe only — feeling stays null.
  assert.equal(detail.theirs.emotion, null);
});

test("sample tools can bring a Wave in at once and start again", async () => {
  const now = Date.parse("2026-11-21T09:00:00Z");
  const sample = createSampleBackend(memoryStore(), () => now);
  const before = (await sample.listWaves()).length;
  await sample.sendRipple(upload);
  await sample.arriveNow();
  assert.equal((await sample.listWaves()).length, before + 1);
  await sample.reset();
  assert.equal((await sample.listWaves()).length, before);
});

test("getMutualWave fetches planet echo card and maps to Wave", async () => {
  const { backend, calls } = fakeServer((call) => {
    if (call.url.endsWith("/api/echoes/mutual/echo-42")) {
      return {
        status: 200,
        body: {
          echo: {
            id: "echo-42",
            state: "mutual",
            mutualAt: "2026-01-01T00:00:00.000Z",
            mine: { id: "p1", countryCode: "IE" },
            theirs: { id: "p2", countryCode: "GB" },
          },
        },
      };
    }
  return { status: 404, body: { error: "missing" } };
  });
  const wave = await backend.getMutualWave("echo-42");
  assert.equal(calls[0]!.url, "https://api.example/api/echoes/mutual/echo-42");
  assert.equal(wave?.id, "echo-42");
  assert.equal(await backend.getMutualWave("ghost"), null);
});
