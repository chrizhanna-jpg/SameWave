import { apiOrigin } from "@/config/env";
import { Platform } from "react-native";

export type BootStepName =
  | "boot_start"
  | "local_hydrate_done"
  | "ready_committed"
  | "country_fetch_start"
  | "country_fetch_done"
  | "boot_complete"
  | "boot_failed"
  | "boot_stall";

export interface BootStepRecord {
  step: BootStepName;
  elapsedMs: number;
}

export interface BootDiagnosticsReporter {
  mark(step: BootStepName): void;
  reportFailure(reason: string): void;
  reportStall(reason: string): void;
}

export function createBootDiagnostics(options: {
  accountId: string;
  getToken: (options?: { fresh?: boolean }) => Promise<string | null>;
  bootAttempt: number;
}): BootDiagnosticsReporter {
  const startedAt = Date.now();
  const steps: BootStepRecord[] = [];
  let sent = false;

  const mark = (step: BootStepName) => {
    steps.push({ step, elapsedMs: Date.now() - startedAt });
  };

  const send = async (kind: "failed" | "stall", reason: string) => {
    if (sent) return;
    sent = true;
    mark(kind === "failed" ? "boot_failed" : "boot_stall");
    try {
      const token = await options.getToken({ fresh: true }).catch(() => null);
      if (!token) return;
      await fetch(`${apiOrigin()}/api/users/me/boot-report`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          kind,
          reason: reason.slice(0, 240),
          bootAttempt: options.bootAttempt,
          platform: Platform.OS,
          steps,
        }),
      });
    } catch {
      /* best-effort telemetry */
    }
  };

  return {
    mark,
    reportFailure: (reason) => void send("failed", reason),
    reportStall: (reason) => void send("stall", reason),
  };
}