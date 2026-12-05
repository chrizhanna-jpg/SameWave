import { fetchCloudflareR2Usage } from "./usageProviders/cloudflareR2Usage";
import { fetchEasUsage } from "./usageProviders/easUsage";
import { fetchNeonUsage } from "./usageProviders/neonUsage";
import { fetchRenderUsage } from "./usageProviders/renderUsage";
import {
  buildUsageMetric,
  monthPeriodUtc,
  type UsageMetricView,
} from "./usageLimitsMath";
import { loadUsagePlanLimits } from "./usagePlanLimits";

export const USAGE_CACHE_MS = 10 * 60 * 1000;

export type UsageServicePanel = {
  id: string;
  name: string;
  status: "ok" | "warn" | "disconnected" | "error";
  plan: string;
  resetAt: string | null;
  resetLabel: string;
  metrics: UsageMetricView[];
  note?: string;
  link?: string;
  disconnectedReason?: string;
};

export type UsageLimitsPayload = {
  services: UsageServicePanel[];
  fetchedAt: string;
  cacheExpiresAt: string;
  fromCache: boolean;
};

let cache: { expiresAt: number; payload: UsageLimitsPayload } | null = null;

export function clearUsageSnapshotCache(): void {
  cache = null;
}

function serviceStatus(
  metrics: UsageMetricView[],
  base: "ok" | "warn" | "error" | "disconnected",
): "ok" | "warn" | "error" | "disconnected" {
  if (base === "disconnected" || base === "error") return base;
  if (base === "warn" || metrics.some((m) => m.warn)) return "warn";
  return "ok";
}

export async function buildUsageLimitsPayload(options?: {
  fetchImpl?: typeof fetch;
  forceRefresh?: boolean;
}): Promise<UsageLimitsPayload> {
  const fetchImpl = options?.fetchImpl ?? fetch;
  const now = Date.now();
  if (
    !options?.forceRefresh &&
    cache &&
    cache.expiresAt > now
  ) {
    return { ...cache.payload, fromCache: true };
  }

  const [neon, render, r2, eas] = await Promise.all([
    fetchNeonUsage(fetchImpl),
    fetchRenderUsage(fetchImpl),
    fetchCloudflareR2Usage(fetchImpl),
    fetchEasUsage(fetchImpl),
  ]);

  const services: UsageServicePanel[] = [];

  if (neon.status === "disconnected") {
    services.push({
      id: "neon",
      name: "Neon Postgres",
      status: "disconnected",
      plan: loadUsagePlanLimits().neon.planLabel,
      resetAt: null,
      resetLabel: "—",
      metrics: [],
      disconnectedReason: neon.reason,
    });
  } else {
    services.push({
      id: "neon",
      name: "Neon Postgres",
      status: serviceStatus(neon.metrics, neon.status),
      plan: neon.plan,
      resetAt: neon.resetAt,
      resetLabel: neon.resetLabel,
      metrics: neon.metrics,
      note: neon.note,
      link: "https://console.neon.tech/",
    });
  }

  if (render.status === "disconnected") {
    services.push({
      id: "render",
      name: "Render (api-server)",
      status: "disconnected",
      plan: loadUsagePlanLimits().render.planLabel,
      resetAt: null,
      resetLabel: "—",
      metrics: [],
      disconnectedReason: render.reason,
      link: loadUsagePlanLimits().render.billingUrl,
    });
  } else {
    services.push({
      id: "render",
      name: "Render (api-server)",
      status: serviceStatus(render.metrics, render.status),
      plan: render.plan,
      resetAt: render.resetAt,
      resetLabel: render.resetLabel,
      metrics: render.metrics,
      note: render.note,
      link: render.billingUrl,
    });
  }

  if (r2.status === "disconnected") {
    services.push({
      id: "cloudflareR2",
      name: "Cloudflare R2 (photos)",
      status: "disconnected",
      plan: loadUsagePlanLimits().cloudflareR2.planLabel,
      resetAt: null,
      resetLabel: "—",
      metrics: [],
      disconnectedReason: r2.reason,
      link: "https://dash.cloudflare.com/",
    });
  } else {
    services.push({
      id: "cloudflareR2",
      name: "Cloudflare R2 (photos)",
      status: serviceStatus(r2.metrics, r2.status),
      plan: r2.plan,
      resetAt: r2.resetAt,
      resetLabel: r2.resetLabel,
      metrics: r2.metrics,
      note: r2.note
        ? `${r2.note} Bucket: ${r2.bucket}.`
        : `Bucket: ${r2.bucket}.`,
      link: "https://dash.cloudflare.com/",
    });
  }

  if (eas.status === "disconnected") {
    services.push({
      id: "eas",
      name: "EAS builds",
      status: "disconnected",
      plan: loadUsagePlanLimits().eas.planLabel,
      resetAt: null,
      resetLabel: "—",
      metrics: [],
      disconnectedReason: eas.reason,
      link: "https://expo.dev/accounts/",
    });
  } else {
    services.push({
      id: "eas",
      name: "EAS builds",
      status: serviceStatus(eas.metrics, eas.status),
      plan: eas.plan,
      resetAt: eas.resetAt,
      resetLabel: eas.resetLabel,
      metrics: eas.metrics,
      note: eas.note,
      link: "https://expo.dev/",
    });
  }

  const fetchedAt = new Date().toISOString();
  const cacheExpiresAt = new Date(now + USAGE_CACHE_MS).toISOString();
  const payload: UsageLimitsPayload = {
    services,
    fetchedAt,
    cacheExpiresAt,
    fromCache: false,
  };
  cache = { expiresAt: now + USAGE_CACHE_MS, payload };
  return payload;
}

/** Labelled sample numbers for UI mock / screenshots (no provider calls). */
export function sampleUsageLimitsPayload(): UsageLimitsPayload {
  const { resetAt, resetLabel } = monthPeriodUtc();
  const cfg = loadUsagePlanLimits();
  const resetIso = resetAt.toISOString();

  const mk = (
    id: string,
    label: string,
    used: number,
    limit: number,
    unit: "bytes" | "hours" | "count",
  ) =>
    buildUsageMetric({ id, label, used, limit, unit });

  const services: UsageServicePanel[] = [
    {
      id: "neon",
      name: "Neon Postgres",
      status: "warn",
      plan: cfg.neon.planLabel,
      resetAt: resetIso,
      resetLabel,
      link: "https://console.neon.tech/",
      metrics: [
        mk(
          "storage",
          cfg.neon.metrics.storage.label,
          402_653_184,
          cfg.neon.metrics.storage.limitBytes,
          "bytes",
        ),
        mk(
          "computeHours",
          cfg.neon.metrics.computeHours.label,
          41,
          cfg.neon.metrics.computeHours.limitHours,
          "hours",
        ),
        mk(
          "egress",
          cfg.neon.metrics.egress.label,
          1_200_000_000,
          cfg.neon.metrics.egress.limitBytes,
          "bytes",
        ),
      ],
      note: "Sample data only — not live usage.",
    },
    {
      id: "render",
      name: "Render (api-server)",
      status: "ok",
      plan: cfg.render.planLabel,
      resetAt: resetIso,
      resetLabel,
      link: cfg.render.billingUrl,
      metrics: [
        mk(
          "instanceHours",
          cfg.render.metrics.instanceHours.label,
          210,
          cfg.render.metrics.instanceHours.limitHours,
          "hours",
        ),
        mk(
          "bandwidth",
          cfg.render.metrics.bandwidth.label,
          2_800_000_000,
          cfg.render.metrics.bandwidth.limitBytes,
          "bytes",
        ),
      ],
      note: "Sample data only — not live usage.",
    },
    {
      id: "cloudflareR2",
      name: "Cloudflare R2 (photos)",
      status: "ok",
      plan: cfg.cloudflareR2.planLabel,
      resetAt: resetIso,
      resetLabel,
      link: "https://dash.cloudflare.com/",
      metrics: [
        mk(
          "storage",
          cfg.cloudflareR2.metrics.storage.label,
          3_500_000_000,
          cfg.cloudflareR2.metrics.storage.limitBytes,
          "bytes",
        ),
        mk(
          "classA",
          cfg.cloudflareR2.metrics.classA.label,
          45_000,
          cfg.cloudflareR2.metrics.classA.limitCount,
          "count",
        ),
        mk(
          "classB",
          cfg.cloudflareR2.metrics.classB.label,
          890_000,
          cfg.cloudflareR2.metrics.classB.limitCount,
          "count",
        ),
      ],
      note: `Sample data only. Bucket: ${cfg.cloudflareR2.defaultBucket}.`,
    },
    {
      id: "eas",
      name: "EAS builds",
      status: "ok",
      plan: cfg.eas.planLabel,
      resetAt: resetIso,
      resetLabel,
      link: "https://expo.dev/",
      metrics: [
        mk(
          "builds",
          cfg.eas.metrics.builds.label,
          8,
          cfg.eas.metrics.builds.limitCount,
          "count",
        ),
      ],
      note: "Sample data only — optional EXPO_TOKEN for live counts.",
    },
  ];

  return {
    services,
    fetchedAt: new Date().toISOString(),
    cacheExpiresAt: new Date(Date.now() + USAGE_CACHE_MS).toISOString(),
    fromCache: false,
  };
}