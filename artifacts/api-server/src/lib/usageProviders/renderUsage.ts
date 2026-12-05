import { loadUsagePlanLimits } from "../usagePlanLimits";
import {
  buildUsageMetric,
  monthPeriodUtc,
  type UsageMetricView,
} from "../usageLimitsMath";

const RENDER_API = "https://api.render.com/v1";

export type RenderUsageResult =
  | { status: "disconnected"; reason: string }
  | {
      status: "ok" | "warn" | "error";
      plan: string;
      resetAt: string;
      resetLabel: string;
      metrics: UsageMetricView[];
      billingUrl: string;
      note?: string;
    };

function env(key: string): string {
  return process.env[key]?.trim() ?? "";
}

function renderHeaders(apiKey: string): Record<string, string> {
  return {
    Authorization: `Bearer ${apiKey}`,
    Accept: "application/json",
  };
}

type MetricPoint = { timestamp: string; value: number };

export function sumMetricValues(points: MetricPoint[] | undefined): number {
  if (!points?.length) return 0;
  return points.reduce(
    (acc, p) => acc + (Number.isFinite(p.value) ? p.value : 0),
    0,
  );
}

/** Instance-hours ≈ Σ(instance_count × resolution seconds) / 3600 */
export function instanceHoursFromMetrics(
  points: MetricPoint[] | undefined,
  resolutionSeconds: number,
): number {
  if (!points?.length || resolutionSeconds <= 0) return 0;
  const instanceSeconds = sumMetricValues(points) * resolutionSeconds;
  return instanceSeconds / 3600;
}

export function parseRenderMetricsBody(body: unknown): {
  bandwidthBytes: number;
  instanceHours: number;
  resolutionSeconds: number;
} {
  const root = body as {
    metrics?: Array<{
      type?: string;
      resolutionSeconds?: number;
      data?: MetricPoint[];
    }>;
  };
  let bandwidthBytes = 0;
  let instanceHours = 0;
  let resolutionSeconds = 60;
  for (const metric of root.metrics ?? []) {
    const type = metric.type ?? "";
    const res = metric.resolutionSeconds ?? 60;
    if (type === "bandwidth_usage") {
      bandwidthBytes = sumMetricValues(metric.data);
      resolutionSeconds = res;
    }
    if (type === "instance_count") {
      instanceHours = instanceHoursFromMetrics(metric.data, res);
      resolutionSeconds = res;
    }
  }
  return { bandwidthBytes, instanceHours, resolutionSeconds };
}

export async function fetchRenderUsage(
  fetchImpl: typeof fetch = fetch,
): Promise<RenderUsageResult> {
  const apiKey = env("RENDER_API_KEY");
  if (!apiKey) {
    return { status: "disconnected", reason: "RENDER_API_KEY not set" };
  }

  const cfg = loadUsagePlanLimits().render;
  const { periodStart, periodEnd, resetAt, resetLabel } = monthPeriodUtc();
  const serviceId = env("RENDER_SERVICE_ID") || cfg.serviceId;

  const limitMetrics = (): UsageMetricView[] => [
    buildUsageMetric({
      id: "instanceHours",
      label: cfg.metrics.instanceHours.label,
      used: null,
      limit: cfg.metrics.instanceHours.limitHours,
      unit: "hours",
    }),
    buildUsageMetric({
      id: "bandwidth",
      label: cfg.metrics.bandwidth.label,
      used: null,
      limit: cfg.metrics.bandwidth.limitBytes,
      unit: "bytes",
    }),
  ];

  try {
    const url = new URL(`${RENDER_API}/metrics`);
    url.searchParams.set("resourceId", serviceId);
    url.searchParams.append("metricTypes", "bandwidth_usage");
    url.searchParams.append("metricTypes", "instance_count");
    url.searchParams.set("startTime", periodStart.toISOString());
    url.searchParams.set("endTime", periodEnd.toISOString());
    url.searchParams.set("resolution", "3600");

    const res = await fetchImpl(url.toString(), {
      headers: renderHeaders(apiKey),
    });

    if (!res.ok) {
      return {
        status: "ok",
        plan: cfg.planLabel,
        resetAt: resetAt.toISOString(),
        resetLabel,
        metrics: limitMetrics(),
        billingUrl: cfg.billingUrl,
        note: `Live metrics unavailable (${res.status}). Plan limits shown — see Render billing.`,
      };
    }

    const parsed = parseRenderMetricsBody(await res.json());
    const metrics = [
      buildUsageMetric({
        id: "instanceHours",
        label: cfg.metrics.instanceHours.label,
        used: parsed.instanceHours,
        limit: cfg.metrics.instanceHours.limitHours,
        unit: "hours",
      }),
      buildUsageMetric({
        id: "bandwidth",
        label: cfg.metrics.bandwidth.label,
        used: parsed.bandwidthBytes,
        limit: cfg.metrics.bandwidth.limitBytes,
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
      billingUrl: cfg.billingUrl,
    };
  } catch (err) {
    return {
      status: "ok",
      plan: cfg.planLabel,
      resetAt: resetAt.toISOString(),
      resetLabel,
      metrics: limitMetrics(),
      billingUrl: cfg.billingUrl,
      note: err instanceof Error ? err.message : "Render metrics fetch failed",
    };
  }
}