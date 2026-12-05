import { loadUsagePlanLimits } from "../usagePlanLimits";
import {
  buildUsageMetric,
  monthPeriodUtc,
  type UsageMetricView,
} from "../usageLimitsMath";

const CF_GRAPHQL = "https://api.cloudflare.com/client/v4/graphql";

export type CloudflareR2UsageResult =
  | { status: "disconnected"; reason: string }
  | {
      status: "ok" | "warn" | "error";
      plan: string;
      resetAt: string;
      resetLabel: string;
      bucket: string;
      metrics: UsageMetricView[];
      note?: string;
    };

function env(key: string): string {
  return process.env[key]?.trim() ?? "";
}

function cfHeaders(token: string): Record<string, string> {
  return {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
  };
}

const R2_QUERY = `
query R2BucketUsage($accountTag: string!, $bucketName: string!, $start: DateTime!, $end: DateTime!) {
  viewer {
    accounts(filter: { accountTag: $accountTag }) {
      r2StorageAdaptiveGroups(
        filter: { bucketName: $bucketName, datetime_geq: $start, datetime_leq: $end }
        limit: 1
        orderBy: [datetime_DESC]
      ) {
        max {
          payloadSize
          metadataSize
        }
      }
      r2OperationsAdaptiveGroups(
        filter: { bucketName: $bucketName, datetime_geq: $start, datetime_leq: $end }
        limit: 10000
      ) {
        dimensions {
          actionClass
        }
        sum {
          requests
        }
      }
    }
  }
}
`;

export function parseR2GraphqlResponse(body: unknown): {
  storageBytes: number;
  classA: number;
  classB: number;
} {
  const root = body as {
    data?: {
      viewer?: {
        accounts?: Array<{
          r2StorageAdaptiveGroups?: Array<{
            max?: { payloadSize?: number; metadataSize?: number };
          }>;
          r2OperationsAdaptiveGroups?: Array<{
            dimensions?: { actionClass?: string };
            sum?: { requests?: number };
          }>;
        }>;
      };
    };
    errors?: unknown[];
  };

  const account = root.data?.viewer?.accounts?.[0];
  const storageGroup = account?.r2StorageAdaptiveGroups?.[0]?.max;
  const payload = storageGroup?.payloadSize ?? 0;
  const meta = storageGroup?.metadataSize ?? 0;
  const storageBytes =
    (typeof payload === "number" ? payload : 0) +
    (typeof meta === "number" ? meta : 0);

  let classA = 0;
  let classB = 0;
  for (const row of account?.r2OperationsAdaptiveGroups ?? []) {
    const cls = (row.dimensions?.actionClass ?? "").toUpperCase();
    const requests = row.sum?.requests ?? 0;
    if (!Number.isFinite(requests)) continue;
    if (cls === "CLASS_A" || cls === "A") classA += requests;
    else if (cls === "CLASS_B" || cls === "B") classB += requests;
  }

  return { storageBytes, classA, classB };
}

export async function fetchCloudflareR2Usage(
  fetchImpl: typeof fetch = fetch,
): Promise<CloudflareR2UsageResult> {
  const token = env("CLOUDFLARE_API_TOKEN");
  const accountId = env("CLOUDFLARE_ACCOUNT_ID");
  if (!token || !accountId) {
    const missing = [
      !token ? "CLOUDFLARE_API_TOKEN" : null,
      !accountId ? "CLOUDFLARE_ACCOUNT_ID" : null,
    ]
      .filter(Boolean)
      .join(", ");
    return {
      status: "disconnected",
      reason: `${missing} not set`,
    };
  }

  const cfg = loadUsagePlanLimits().cloudflareR2;
  const bucket =
    env("CLOUDFLARE_R2_BUCKET") || env("R2_BUCKET") || cfg.defaultBucket;
  const { periodStart, periodEnd, resetAt, resetLabel } = monthPeriodUtc();

  try {
    const res = await fetchImpl(CF_GRAPHQL, {
      method: "POST",
      headers: cfHeaders(token),
      body: JSON.stringify({
        query: R2_QUERY,
        variables: {
          accountTag: accountId,
          bucketName: bucket,
          start: periodStart.toISOString(),
          end: periodEnd.toISOString(),
        },
      }),
    });

    if (!res.ok) {
      return {
        status: "error",
        plan: cfg.planLabel,
        resetAt: resetAt.toISOString(),
        resetLabel,
        bucket,
        metrics: [],
        note: `Cloudflare GraphQL HTTP ${res.status}`,
      };
    }

    const json = await res.json();
    if ((json as { errors?: unknown[] }).errors?.length) {
      return {
        status: "error",
        plan: cfg.planLabel,
        resetAt: resetAt.toISOString(),
        resetLabel,
        bucket,
        metrics: [],
        note: "Cloudflare GraphQL returned errors (check token Analytics permission).",
      };
    }

    const parsed = parseR2GraphqlResponse(json);
    const metrics = [
      buildUsageMetric({
        id: "storage",
        label: cfg.metrics.storage.label,
        used: parsed.storageBytes,
        limit: cfg.metrics.storage.limitBytes,
        unit: "bytes",
      }),
      buildUsageMetric({
        id: "classA",
        label: cfg.metrics.classA.label,
        used: parsed.classA,
        limit: cfg.metrics.classA.limitCount,
        unit: "count",
      }),
      buildUsageMetric({
        id: "classB",
        label: cfg.metrics.classB.label,
        used: parsed.classB,
        limit: cfg.metrics.classB.limitCount,
        unit: "count",
      }),
    ];

    const warn = metrics.some((m) => m.warn);
    return {
      status: warn ? "warn" : "ok",
      plan: cfg.planLabel,
      resetAt: resetAt.toISOString(),
      resetLabel,
      bucket,
      metrics,
    };
  } catch (err) {
    return {
      status: "error",
      plan: cfg.planLabel,
      resetAt: resetAt.toISOString(),
      resetLabel,
      bucket,
      metrics: [],
      note: err instanceof Error ? err.message : "Cloudflare fetch failed",
    };
  }
}