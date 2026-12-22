import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";

import { bestEffortPurgePhotoObjects } from "./bestEffortPurgePhotoObjects";
import {
  resetR2ForTests,
  setR2SenderForTests,
  type R2CommandSender,
} from "./r2PhotoStore";

const ENV_KEYS = [
  "R2_ACCOUNT_ID",
  "R2_ACCESS_KEY_ID",
  "R2_SECRET_ACCESS_KEY",
  "R2_BUCKET",
  "R2_PUBLIC_BASE_URL",
] as const;

const saved: Partial<Record<(typeof ENV_KEYS)[number], string | undefined>> = {};

function rememberEnv(): void {
  for (const key of ENV_KEYS) saved[key] = process.env[key];
}

function restoreEnv(): void {
  for (const key of ENV_KEYS) {
    const value = saved[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
}

function enableR2Env(): void {
  process.env.R2_ACCOUNT_ID = "acct";
  process.env.R2_ACCESS_KEY_ID = "key";
  process.env.R2_SECRET_ACCESS_KEY = "secret";
  process.env.R2_BUCKET = "photos";
  process.env.R2_PUBLIC_BASE_URL = "https://cdn.example";
}

class FakeS3 implements R2CommandSender {
  commands: Array<{ name: string; input: Record<string, unknown> }> = [];
  fail = false;

  async send(command: {
    constructor: { name: string };
    input?: unknown;
  }): Promise<unknown> {
    this.commands.push({
      name: command.constructor.name,
      input: (command.input ?? {}) as Record<string, unknown>,
    });
    if (this.fail) throw new Error("r2 delete failed");
    return {};
  }
}

describe("bestEffortPurgePhotoObjects", () => {
  afterEach(() => {
    restoreEnv();
    resetR2ForTests();
  });

  it("deletes the four photo object keys", async () => {
    rememberEnv();
    enableR2Env();
    const fake = new FakeS3();
    setR2SenderForTests(fake);

    await bestEffortPurgePhotoObjects({
      originalKey: "photos/abc/original",
      displayKey: "photos/abc/display",
      deckPreviewKey: "photos/abc/deck-preview",
      audioKey: "photos/abc/audio",
    });

    assert.equal(fake.commands.length, 1);
    assert.equal(fake.commands[0]?.name, "DeleteObjectsCommand");
    const payload = fake.commands[0]?.input.Delete as {
      Objects: Array<{ Key: string }>;
    };
    assert.deepEqual(
      payload.Objects.map((obj) => obj.Key).sort(),
      [
        "photos/abc/audio",
        "photos/abc/deck-preview",
        "photos/abc/display",
        "photos/abc/original",
      ],
    );
  });

  it("swallows R2 errors so take-down still succeeds", async () => {
    rememberEnv();
    enableR2Env();
    const fake = new FakeS3();
    fake.fail = true;
    setR2SenderForTests(fake);
    const warnings: unknown[] = [];

    await bestEffortPurgePhotoObjects(
      { originalKey: "photos/abc/original" },
      {
        warn: ((obj: unknown) => {
          warnings.push(obj);
        }) as never,
      },
      { photoId: "abc" },
    );

    assert.equal(warnings.length, 1);
  });
});
