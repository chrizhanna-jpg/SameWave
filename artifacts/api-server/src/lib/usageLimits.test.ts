import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  formatBytes,
  usagePercent,
  usageWarn,
  USAGE_WARN_PERCENT,
  buildUsageMetric,
} from "./usageLimitsMath";
import {
  instanceHoursFromMetrics,
  parseRenderMetricsBody,
  sumMetricValues,
} from "./usageProviders/renderUsage";
import {
  peakConsumptionMetric,
  sumConsumptionMetric,
} from "./usageProviders/neonUsage";
import {
  aggregateR2ListPages,
  fetchCloudflareR2Usage,
} from "./usageProviders/cloudflareR2Usage";
import { countBuildsThisMonth as easCount } from "./usageProviders/easUsage";
import {
  buildUsageLimitsPayload,
  clearUsageSnapshotCache,
  sampleUsageLimitsPayload,
  USAGE_PROVIDER_SETUP_HINT,
  usageProviderSetupHint,
} from "./usageSnapshot";

const here = path.dirname(fileURLToPath(import.meta.url));

test("usagePercent and warn threshold at 80%", () => {
  assert.equal(usagePercent(80, 100), 80);
  assert.equal(usageWarn(79.9), false);
  assert.equal(usageWarn(80), true);
  assert.equal(USAGE_WARN_PERCENT, 80);
  const m = buildUsageMetric({
    id: "x",
    label: "Test",
    used: 85,
    limit: 100,
    unit: "count",
  });
  assert.equal(m.warn, true);
  assert.equal(m.percent, 85);
});

test("formatBytes handles plan-sized caps", () => {
  assert.match(formatBytes(536_870_912), /512 MB|0.5 GB/);
});

test("neon consumption parsers sum and peak", () => {
  const periods = [
    {
      consumption: {
        data_transfer_bytes: 100,
        logical_size_bytes: 50,
      },
    },
    {
      consumption: {
        data_transfer_bytes: 40,
        logical_size_bytes: 120,
      },
    },
  ];
  assert.equal(sumConsumptionMetric(periods, "data_transfer_bytes"), 140);
  assert.equal(peakConsumptionMetric(periods, "logical_size_bytes"), 120);
});

test("render metrics parser totals bandwidth and instance hours", () => {
  const body = {
    metrics: [
      {
        type: "bandwidth_usage",
        resolutionSeconds: 3600,
        data: [
          { timestamp: "2026-12-01T00:00:00Z", value: 1_000_000 },
          { timestamp: "2026-12-01T01:00:00Z", value: 500_000 },
        ],
      },
      {
        type: "instance_count",
        resolutionSeconds: 3600,
        data: [
          { timestamp: "2026-12-01T00:00:00Z", value: 1 },
          { timestamp: "2026-12-01T01:00:00Z", value: 1 },
        ],
      },
    ],
  };
  const parsed = parseRenderMetricsBody(body);
  assert.equal(parsed.bandwidthBytes, 1_500_000);
  assert.equal(parsed.instanceHours, 2);
  assert.equal(sumMetricValues(undefined), 0);
  assert.equal(instanceHoursFromMetrics([], 3600), 0);
});

test("R2 list pages aggregate object count and bytes", () => {
  const stats = aggregateR2ListPages([
    {
      Contents: [{ Size: 100 }, { Size: 50 }],
      IsTruncated: true,
      NextContinuationToken: "t1",
    },
    {
      Contents: [{ Size: 200 }],
      IsTruncated: false,
    },
  ]);
  assert.equal(stats.objectCount, 3);
  assert.equal(stats.totalBytes, 350);
});

test("fetchCloudflareR2Usage lists bucket via injected listBucket", async () => {
  const saved = {
    R2_ACCOUNT_ID: process.env.R2_ACCOUNT_ID,
    R2_ACCESS_KEY_ID: process.env.R2_ACCESS_KEY_ID,
    R2_SECRET_ACCESS_KEY: process.env.R2_SECRET_ACCESS_KEY,
    R2_BUCKET: process.env.R2_BUCKET,
  };
  process.env.R2_ACCOUNT_ID = "acct";
  process.env.R2_ACCESS_KEY_ID = "key";
  process.env.R2_SECRET_ACCESS_KEY = "secret";
  process.env.R2_BUCKET = "photos-test";

  const result = await fetchCloudflareR2Usage({
    listBucket: async () => ({ objectCount: 2, totalBytes: 5000 }),
  });
  assert.equal(result.status, "ok");
  if (result.status === "disconnected") {
    assert.fail("expected connected R2 usage");
  }
  assert.equal(result.bucket, "photos-test");
  const storage = result.metrics.find((m) => m.id === "storage");
  assert.equal(storage?.used, 5000);
  const objects = result.metrics.find((m) => m.id === "objectCount");
  assert.equal(objects?.used, 2);
  assert.equal(objects?.limit, null);

  for (const [key, val] of Object.entries(saved)) {
    if (val === undefined) delete process.env[key];
    else process.env[key] = val;
  }
});

test("EAS build counter respects month window", () => {
  const start = new Date("2026-12-01T00:00:00.000Z");
  const end = new Date("2026-12-05T12:00:00.000Z");
  const builds = [
    { createdAt: "2026-11-30T23:59:00Z" },
    { createdAt: "2026-12-02T10:00:00Z" },
    { createdAt: "2026-12-06T00:00:00Z" },
  ];
  assert.equal(easCount(builds, start, end), 1);
});

test("missing provider tokens yield disconnected services", async () => {
  const saved = {
    NEON_API_KEY: process.env.NEON_API_KEY,
    RENDER_API_KEY: process.env.RENDER_API_KEY,
    R2_ACCOUNT_ID: process.env.R2_ACCOUNT_ID,
    R2_ACCESS_KEY_ID: process.env.R2_ACCESS_KEY_ID,
    R2_SECRET_ACCESS_KEY: process.env.R2_SECRET_ACCESS_KEY,
    R2_BUCKET: process.env.R2_BUCKET,
    EXPO_TOKEN: process.env.EXPO_TOKEN,
  };
  delete process.env.NEON_API_KEY;
  delete process.env.RENDER_API_KEY;
  delete process.env.R2_ACCOUNT_ID;
  delete process.env.R2_ACCESS_KEY_ID;
  delete process.env.R2_SECRET_ACCESS_KEY;
  delete process.env.R2_BUCKET;
  delete process.env.EXPO_TOKEN;
  clearUsageSnapshotCache();

  const payload = await buildUsageLimitsPayload({
    fetchImpl: async () => {
      throw new Error("fetch should not run when tokens missing");
    },
    forceRefresh: true,
  });

  const neon = payload.services.find((s) => s.id === "neon");
  const render = payload.services.find((s) => s.id === "render");
  const r2 = payload.services.find((s) => s.id === "cloudflareR2");
  assert.equal(neon?.status, "disconnected");
  assert.equal(render?.status, "disconnected");
  assert.equal(r2?.status, "disconnected");
  assert.equal(payload.setupHint, USAGE_PROVIDER_SETUP_HINT);

  for (const [key, val] of Object.entries(saved)) {
    if (val === undefined) delete process.env[key];
    else process.env[key] = val;
  }
  clearUsageSnapshotCache();
});

test("usageProviderSetupHint hidden when both API keys set", () => {
  const saved = {
    NEON_API_KEY: process.env.NEON_API_KEY,
    RENDER_API_KEY: process.env.RENDER_API_KEY,
  };
  process.env.NEON_API_KEY = "neon-test";
  process.env.RENDER_API_KEY = "render-test";
  assert.equal(usageProviderSetupHint(), null);
  for (const [key, val] of Object.entries(saved)) {
    if (val === undefined) delete process.env[key];
    else process.env[key] = val;
  }
});

test("sample usage payload is labelled and includes warn state", () => {
  const sample = sampleUsageLimitsPayload();
  const neon = sample.services.find((s) => s.id === "neon");
  assert.ok(neon?.note?.includes("Sample"));
  assert.equal(neon?.status, "warn");
});

function readRepoFile(relFromApiServer: string): string {
  const candidates = [
    path.join(here, relFromApiServer),
    path.join(here, "..", relFromApiServer),
    path.join(here, "src", relFromApiServer),
  ];
  for (const p of candidates) {
    try {
      return readFileSync(p, "utf8");
    } catch {
      // try next
    }
  }
  throw new Error(`missing ${relFromApiServer}`);
}

test("admin route and moderation UI wire usage-limits", () => {
  const admin = readRepoFile("routes/admin.ts");
  const page = readRepoFile("routes/moderationPage.ts");
  assert.match(admin, /\/admin\/usage-limits/);
  assert.match(admin, /buildUsageLimitsPayload/);
  assert.match(page, /Usage &amp; limits/);
  assert.match(page, /usage-limits/);
  assert.match(page, /usage-bar/);
  assert.match(page, /usageSetupHint/);
  assert.match(page, /setupHint/);
});