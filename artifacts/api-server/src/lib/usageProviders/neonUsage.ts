import { loadUsagePlanLimits } from "../usagePlanLimits";
import {
  buildUsageMetric,
  monthPeriodUtc,
  type UsageMetricView,
} from "../usageLimitsMath";

const NEON_API = "https://console.neon.tech/api/v2";

export type NeonUsageResult =
  | { status: "disconnected"; reason: string }
  | {
      status: "ok" | "warn" | "error";
      plan: string;
      resetAt: string;
      resetLabel: string;
      metrics: UsageMetricView[];
      note?: string;
    };

function env(key: string): string {
  return process.env[key]?.trim() ?? "";
}

function neonHeaders(apiKey: string): Record<string, string> {
  return {
    Authorization: `Bearer ${apiKey}`,
    Accept: "application/json",
  };
}

/** Sum numeric fields across consumption history buckets for one metric key. */
export function sumConsumptionMetric(
  periods: unknown,
  field: string,
): number {
  if (!Array.isArray(periods)) return 0;
  let sum = 0;
  for (const period of periods) {
    const row = period as Record<string, unknown>;
    const consumption = row.consumption as Record<string, unknown> | undefined;
    if (!consumption) continue;
    const v = consumption[field];
    if (typeof v === "number" && Number.isFinite(v)) sum += v;
  }
  return sum;
}

/** Peak storage from consumption periods (bytes). */
export function peakConsumptionMetric(
  periods: unknown,
  field: string,
): number {
  if (!Array.isArray(periods)) return 0;
  let peak = 0;
  for (const period of periods) {
    const row = period as Record<string, unknown>;
    const consumption = row.consumption as Record<string, unknown> | undefined;
    if (!consumption) continue;
    const v = consumption[field];
    if (typeof v === "number" && Number.isFinite(v) && v > peak) peak = v;
  }
  return peak;
}

export async function fetchNeonUsage(
  fetchImpl: typeof fetch = fetch,
): Promise<NeonUsageResult> {
  const apiKey = env("NEON_API_KEY");
  if (!apiKey) {
    return { status: "disconnected", reason: "NEON_API_KEY not set" };
  }

  const cfg = loadUsagePlanLimits().neon;
  const { periodStart, periodEnd, resetAt, resetLabel } = monthPeriodUtc();
  const from = periodStart.toISOString();
  const to = periodEnd.toISOString();
  const projectId = env("NEON_PROJECT_ID") || cfg.projectId;

  try {
    const projectRes = await fetchImpl(
      `${NEON_API}/projects/${encodeURIComponent(projectId)}`,
      { headers: neonHeaders(apiKey) },
    );
    if (!projectRes.ok) {
      return {
        status: "error",
        plan: cfg.planLabel,
        resetAt: resetAt.toISOString(),
        resetLabel,
        metrics: [],
        note: `Neon project lookup failed (${projectRes.status})`,
      };
    }
    const projectBody = (await projectRes.json()) as {
      project?: { org_id?: string };
    };
    const orgId = env("NEON_ORG_ID") || projectBody.project?.org_id;

    const params = new URLSearchParams({
      from,
      to,
      granularity: "daily",
    });
    params.append("project_ids", projectId);
    const metricNames = [
      "logical_size_bytes",
      "active_time_seconds",
      "compute_time_seconds",
      "data_transfer_bytes",
      "written_data_bytes",
    ];
    for (const m of metricNames) params.append("metrics", m);

    if (orgId) params.set("org_id", orgId);

    const historyRes = await fetchImpl(
      `${NEON_API}/consumption_history/projects?${params}`,
      { headers: neonHeaders(apiKey) },
    );

    let periods: unknown = [];
    if (historyRes.ok) {
      const body = (await historyRes.json()) as {
        projects?: Array<{ periods?: unknown }>;
      };
      periods = body.projects?.[0]?.periods ?? [];
    }

    let storageBytes = peakConsumptionMetric(periods, "logical_size_bytes");
    if (storageBytes <= 0) {
      const branchesRes = await fetchImpl(
        `${NEON_API}/projects/${encodeURIComponent(projectId)}/branches`,
        { headers: neonHeaders(apiKey) },
      );
      if (branchesRes.ok) {
        const branchesBody = (await branchesRes.json()) as {
          branches?: Array<{
            current_state?: { logical_size?: number };
          }>;
        };
        for (const b of branchesBody.branches ?? []) {
          const sz = b.current_state?.logical_size;
          if (typeof sz === "number" && sz > storageBytes) storageBytes = sz;
        }
      }
    }

    const activeSeconds = sumConsumptionMetric(periods, "active_time_seconds");
    const computeSeconds = sumConsumptionMetric(
      periods,
      "compute_time_seconds",
    );
    const computeSecondsUsed =
      activeSeconds > 0 ? activeSeconds : computeSeconds;
    const computeHours = computeSecondsUsed / 3600;
    const egressBytes = sumConsumptionMetric(periods, "data_transfer_bytes");

    const metrics = [
      buildUsageMetric({
        id: "storage",
        label: cfg.metrics.storage.label,
        used: storageBytes,
        limit: cfg.metrics.storage.limitBytes,
        unit: "bytes",
      }),
      buildUsageMetric({
        id: "computeHours",
        label: cfg.metrics.computeHours.label,
        used: computeHours,
        limit: cfg.metrics.computeHours.limitHours,
        unit: "hours",
      }),
      buildUsageMetric({
        id: "egress",
        label: cfg.metrics.egress.label,
        used: egressBytes,
        limit: cfg.metrics.egress.limitBytes,
        unit: "bytes",
      }),
    ];

    const warn = metrics.some((m) => m.warn);
    return {
      status: warn ? "warn" : "ok",
      plan: cfg.planLabel,
      resetAt: resetAt.toISOString(),
      resetLabel,
      metrics,
      note: historyRes.ok
        ? undefined
        : "Consumption history unavailable; storage may still reflect branch size.",
    };
  } catch (err) {
    return {
      status: "error",
      plan: cfg.planLabel,
      resetAt: resetAt.toISOString(),
      resetLabel,
      metrics: [],
      note: err instanceof Error ? err.message : "Neon fetch failed",
    };
  }
}