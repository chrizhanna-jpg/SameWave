import { loadUsagePlanLimits } from "../usagePlanLimits";
import {
  buildUsageMetric,
  monthPeriodUtc,
  type UsageMetricView,
} from "../usageLimitsMath";

const EXPO_API = "https://api.expo.dev/v2";

export type EasUsageResult =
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

export function countBuildsThisMonth(
  builds: Array<{ createdAt?: string }>,
  periodStart: Date,
  periodEnd: Date,
): number {
  let n = 0;
  for (const b of builds) {
    if (!b.createdAt) continue;
    const t = Date.parse(b.createdAt);
    if (!Number.isFinite(t)) continue;
    if (t >= periodStart.getTime() && t <= periodEnd.getTime()) n += 1;
  }
  return n;
}

export async function fetchEasUsage(
  fetchImpl: typeof fetch = fetch,
): Promise<EasUsageResult> {
  const token = env("EXPO_TOKEN") || env("EAS_ACCESS_TOKEN");
  if (!token) {
    return {
      status: "disconnected",
      reason: "EXPO_TOKEN not set (optional)",
    };
  }

  const cfg = loadUsagePlanLimits().eas;
  const { periodStart, periodEnd, resetAt, resetLabel } = monthPeriodUtc();
  const projectId = env("EAS_PROJECT_ID") || cfg.projectId;

  try {
    const url = `${EXPO_API}/projects/${encodeURIComponent(projectId)}/builds?limit=100`;
    const res = await fetchImpl(url, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
      },
    });

    if (!res.ok) {
      return {
        status: "error",
        plan: cfg.planLabel,
        resetAt: resetAt.toISOString(),
        resetLabel,
        metrics: [],
        note: `Expo builds API ${res.status}`,
      };
    }

    const body = (await res.json()) as {
      data?: Array<{ createdAt?: string }>;
    };
    const count = countBuildsThisMonth(
      body.data ?? [],
      periodStart,
      periodEnd,
    );

    const metrics = [
      buildUsageMetric({
        id: "builds",
        label: cfg.metrics.builds.label,
        used: count,
        limit: cfg.metrics.builds.limitCount,
        unit: "count",
      }),
    ];

    const warn = metrics.some((m) => m.warn);
    return {
      status: warn ? "warn" : "ok",
      plan: cfg.planLabel,
      resetAt: resetAt.toISOString(),
      resetLabel,
      metrics,
      note:
        (body.data?.length ?? 0) >= 100
          ? "Counted first 100 builds returned by Expo API this request."
          : undefined,
    };
  } catch (err) {
    return {
      status: "error",
      plan: cfg.planLabel,
      resetAt: resetAt.toISOString(),
      resetLabel,
      metrics: [],
      note: err instanceof Error ? err.message : "EAS fetch failed",
    };
  }
}