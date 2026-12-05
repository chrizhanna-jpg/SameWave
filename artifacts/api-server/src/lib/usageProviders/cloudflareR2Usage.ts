import { ListObjectsV2Command, type S3Client } from "@aws-sdk/client-s3";
import { getR2S3Client, readR2S3Credentials } from "../r2PhotoStore";
import { loadUsagePlanLimits } from "../usagePlanLimits";
import {
  buildUsageMetric,
  monthPeriodUtc,
  type UsageMetricView,
} from "../usageLimitsMath";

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

export type R2ListPage = {
  Contents?: Array<{ Size?: number }>;
  IsTruncated?: boolean;
  NextContinuationToken?: string;
};

export function aggregateR2ListPages(
  pages: R2ListPage[],
): { objectCount: number; totalBytes: number } {
  let objectCount = 0;
  let totalBytes = 0;
  for (const page of pages) {
    for (const obj of page.Contents ?? []) {
      objectCount += 1;
      const size = obj.Size ?? 0;
      if (Number.isFinite(size) && size > 0) totalBytes += size;
    }
  }
  return { objectCount, totalBytes };
}

async function listR2BucketStats(
  client: S3Client,
  bucket: string,
): Promise<{ objectCount: number; totalBytes: number }> {
  const pages: R2ListPage[] = [];
  let continuationToken: string | undefined;
  do {
    const out = await client.send(
      new ListObjectsV2Command({
        Bucket: bucket,
        ContinuationToken: continuationToken,
      }),
    );
    pages.push(out);
    continuationToken = out.IsTruncated ? out.NextContinuationToken : undefined;
  } while (continuationToken);
  return aggregateR2ListPages(pages);
}

const R2_CREDENTIAL_VARS = [
  "R2_ACCOUNT_ID",
  "R2_ACCESS_KEY_ID",
  "R2_SECRET_ACCESS_KEY",
  "R2_BUCKET",
] as const;

function missingR2CredentialReason(): string {
  const missing = R2_CREDENTIAL_VARS.filter(
    (name) => !(process.env[name]?.trim() ?? ""),
  );
  return `${missing.join(", ")} not set`;
}

export async function fetchCloudflareR2Usage(options?: {
  listBucket?: () => Promise<{ objectCount: number; totalBytes: number }>;
}): Promise<CloudflareR2UsageResult> {
  const creds = readR2S3Credentials();
  if (!creds) {
    return {
      status: "disconnected",
      reason: missingR2CredentialReason(),
    };
  }

  const cfg = loadUsagePlanLimits().cloudflareR2;
  const bucket = creds.bucket;
  const { resetAt, resetLabel } = monthPeriodUtc();

  const listBucket =
    options?.listBucket ??
    (async () => {
      const client = getR2S3Client();
      if (!client) {
        throw new Error("R2 S3 client unavailable");
      }
      return listR2BucketStats(client, bucket);
    });

  try {
    const { objectCount, totalBytes } = await listBucket();
    const metrics = [
      buildUsageMetric({
        id: "storage",
        label: cfg.metrics.storage.label,
        used: totalBytes,
        limit: cfg.metrics.storage.limitBytes,
        unit: "bytes",
      }),
      buildUsageMetric({
        id: "objectCount",
        label: cfg.metrics.objectCount.label,
        used: objectCount,
        limit: null,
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
      note: "Totals from S3 ListObjectsV2 (read-only).",
    };
  } catch (err) {
    return {
      status: "error",
      plan: cfg.planLabel,
      resetAt: resetAt.toISOString(),
      resetLabel,
      bucket,
      metrics: [],
      note: err instanceof Error ? err.message : "R2 list failed",
    };
  }
}