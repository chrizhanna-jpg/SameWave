/**
 * Free-tier plan caps for the moderation Usage & limits panel.
 * Values live in config/usagePlanLimits.json (not provider APIs).
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export type UsagePlanLimitsConfig = {
  neon: {
    projectId: string;
    planLabel: string;
    resetCycle: "monthly";
    metrics: {
      storage: { label: string; limitBytes: number };
      computeHours: { label: string; limitHours: number };
      egress: { label: string; limitBytes: number };
    };
  };
  render: {
    serviceId: string;
    planLabel: string;
    billingUrl: string;
    resetCycle: "monthly";
    metrics: {
      instanceHours: { label: string; limitHours: number };
      bandwidth: { label: string; limitBytes: number };
    };
  };
  cloudflareR2: {
    planLabel: string;
    resetCycle: "monthly";
    defaultBucket: string;
    metrics: {
      storage: { label: string; limitBytes: number };
      classA: { label: string; limitCount: number };
      classB: { label: string; limitCount: number };
    };
  };
  eas: {
    planLabel: string;
    resetCycle: "monthly";
    optional: boolean;
    projectId: string;
    metrics: {
      builds: { label: string; limitCount: number };
    };
  };
};

let cached: UsagePlanLimitsConfig | null = null;

function configCandidates(): string[] {
  const candidates: string[] = [];
  try {
    const here = path.dirname(fileURLToPath(import.meta.url));
    const apiServerRoot = path.resolve(here, "../..");
    candidates.push(path.join(apiServerRoot, "config", "usagePlanLimits.json"));
    candidates.push(path.join(here, "config", "usagePlanLimits.json"));
  } catch {
    // import.meta.url unavailable
  }
  candidates.push(path.join(process.cwd(), "config", "usagePlanLimits.json"));
  candidates.push(
    path.join(
      process.cwd(),
      "artifacts",
      "api-server",
      "config",
      "usagePlanLimits.json",
    ),
  );
  return candidates;
}

export function loadUsagePlanLimits(): UsagePlanLimitsConfig {
  if (cached) return cached;
  for (const configPath of configCandidates()) {
    try {
      const raw = readFileSync(configPath, "utf8");
      cached = JSON.parse(raw) as UsagePlanLimitsConfig;
      return cached;
    } catch {
      // try next
    }
  }
  throw new Error("usagePlanLimits.json not found");
}

/** For tests — reset module cache after config edits. */
export function clearUsagePlanLimitsCache(): void {
  cached = null;
}