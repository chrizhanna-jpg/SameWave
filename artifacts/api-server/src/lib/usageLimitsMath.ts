export const USAGE_WARN_PERCENT = 80;

export type UsageMetricUnit = "bytes" | "hours" | "count";

export function usagePercent(used: number, limit: number): number | null {
  if (!Number.isFinite(used) || !Number.isFinite(limit) || limit <= 0) return null;
  return Math.min(100, Math.round((used / limit) * 1000) / 10);
}

export function usageWarn(percent: number | null): boolean {
  return percent !== null && percent >= USAGE_WARN_PERCENT;
}

export function monthPeriodUtc(now = new Date()): {
  periodStart: Date;
  periodEnd: Date;
  resetAt: Date;
  resetLabel: string;
} {
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth();
  const periodStart = new Date(Date.UTC(y, m, 1, 0, 0, 0, 0));
  const periodEnd = now;
  const resetAt = new Date(Date.UTC(y, m + 1, 1, 0, 0, 0, 0));
  const resetLabel = resetAt.toISOString().slice(0, 10) + " (UTC)";
  return { periodStart, periodEnd, resetAt, resetLabel };
}

export function formatBytes(n: number): string {
  if (!Number.isFinite(n) || n < 0) return "—";
  const units = ["B", "KB", "MB", "GB", "TB"] as const;
  let v = n;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i += 1;
  }
  const digits = v >= 100 || i === 0 ? 0 : v >= 10 ? 1 : 2;
  return `${v.toFixed(digits)} ${units[i]}`;
}

export function formatHours(n: number): string {
  if (!Number.isFinite(n) || n < 0) return "—";
  if (n >= 100) return `${Math.round(n)} h`;
  return `${Math.round(n * 10) / 10} h`;
}

export function formatCount(n: number): string {
  if (!Number.isFinite(n) || n < 0) return "—";
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 10_000) return `${Math.round(n / 1000)}k`;
  return String(Math.round(n));
}

export function formatMetricValue(n: number, unit: UsageMetricUnit): string {
  if (unit === "bytes") return formatBytes(n);
  if (unit === "hours") return formatHours(n);
  return formatCount(n);
}

export type UsageMetricView = {
  id: string;
  label: string;
  used: number | null;
  limit: number | null;
  unit: UsageMetricUnit;
  percent: number | null;
  warn: boolean;
  usedLabel: string;
  limitLabel: string;
};

export function buildUsageMetric(args: {
  id: string;
  label: string;
  used: number | null;
  limit: number | null;
  unit: UsageMetricUnit;
}): UsageMetricView {
  const percent =
    args.used !== null && args.limit !== null
      ? usagePercent(args.used, args.limit)
      : null;
  const unit = args.unit;
  return {
    id: args.id,
    label: args.label,
    used: args.used,
    limit: args.limit,
    unit,
    percent,
    warn: usageWarn(percent),
    usedLabel:
      args.used !== null ? formatMetricValue(args.used, unit) : "—",
    limitLabel:
      args.limit !== null ? formatMetricValue(args.limit, unit) : "—",
  };
}