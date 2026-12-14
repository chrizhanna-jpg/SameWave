/**
 * Preview / field debugging without on-screen overlay. Logs on change only.
 */

const LOG_PREFIX = "[SW-DIAG]";

export type SwDiagContext = {
  commit: string;
  updateId: string;
  channel: string;
  sessionStatus: string;
  sessionFlags: string;
  bootReady: boolean;
  country: string;
  pathname: string;
};

let context: SwDiagContext | null = null;
let lastApi: { method: string; path: string; status: number } | null = null;
let lastLoggedLine = "";

/** Short git sha baked into EAS updates (EXPO_PUBLIC_GIT_COMMIT). */
export function swDiagCommitLabel(): string {
  const fromEnv = (process.env.EXPO_PUBLIC_GIT_COMMIT ?? "").trim();
  return fromEnv ? fromEnv.slice(0, 7) : "dev";
}

/** Full commit for API headers. */
export function swDiagCommitFull(): string {
  return (process.env.EXPO_PUBLIC_GIT_COMMIT ?? "").trim() || "dev";
}

export function swDiagEasUpdateId8(): string {
  try {
    const Updates = require("expo-updates") as typeof import("expo-updates");
    return Updates.updateId ? String(Updates.updateId).slice(0, 8) : "embedded";
  } catch {
    return "embedded";
  }
}

export function swDiagEasChannel(): string {
  try {
    const Updates = require("expo-updates") as typeof import("expo-updates");
    return Updates.channel ? String(Updates.channel) : "?";
  } catch {
    return "?";
  }
}

/** API path for diag — no query string (excludeIds can be huge). */
export function swDiagApiPathOnly(path: string): string {
  const noHash = path.split("#", 1)[0] ?? path;
  const noQuery = noHash.split("?", 1)[0] ?? noHash;
  return noQuery || "/";
}

export function swDiagRequestHeaders(): Record<string, string> {
  const out: Record<string, string> = {};
  const commit = swDiagCommitFull();
  const update = swDiagEasUpdateId8();
  if (commit && commit !== "dev") out["X-SameWave-Commit"] = commit;
  if (update && update !== "embedded") out["X-SameWave-Update"] = update;
  return out;
}

export function setSwDiagContext(next: SwDiagContext): void {
  context = next;
  emitSwDiagIfChanged();
}

/** Upload prep failed before any POST /api/photos (step is a short snake_case id). */
export function logSwDiagUploadPrepFail(step: string, message: string): void {
  const safeStep = step.trim() || "unknown";
  const snippet = message.trim().slice(0, 120);
  console.log(`${LOG_PREFIX} upload_prep_fail step=${safeStep} ${snippet}`);
}

export function noteSwDiagApiResult(method: string, path: string, status: number): void {
  const pathOnly = swDiagApiPathOnly(path);
  const methodUp = method.toUpperCase();
  if (
    lastApi &&
    lastApi.method === methodUp &&
    lastApi.path === pathOnly &&
    lastApi.status === status
  ) {
    return;
  }
  lastApi = { method: methodUp, path: pathOnly, status };
  emitSwDiagIfChanged();
}

function emitSwDiagIfChanged(): void {
  if (!context) return;
  const apiBit = lastApi
    ? `${lastApi.method} ${lastApi.path} → ${lastApi.status}`
    : "api: (none yet)";
  const parts = [
    `commit ${context.commit}`,
    `upd ${context.updateId} ${context.channel}`,
    `sess ${context.sessionStatus}`,
    context.sessionFlags,
    `boot r=${context.bootReady ? 1 : 0} c=${context.country}`,
    `path ${context.pathname}`,
    apiBit,
  ].filter(Boolean);
  const line = `${LOG_PREFIX} ${parts.join(" · ")}`;
  if (line === lastLoggedLine) return;
  lastLoggedLine = line;
  console.log(line);
}