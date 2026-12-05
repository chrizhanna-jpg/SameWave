/**
 * Env flags for the early-testing automated Daily topic + Feeling picker.
 * Default: enabled with a 7-day upload window until DAILY_TOPIC_AUTOMATION_UNTIL (if set).
 */
export type DailyTopicAutomationConfig = {
  enabled: boolean;
  windowDays: number;
  /** Close runner-up: within this many uploads of the leader (inclusive). */
  closeRunnerUpGap: number;
};

function parseBool(raw: string | undefined, defaultValue: boolean): boolean {
  if (raw == null || raw.trim() === "") return defaultValue;
  const v = raw.trim().toLowerCase();
  if (["0", "false", "no", "off"].includes(v)) return false;
  if (["1", "true", "yes", "on"].includes(v)) return true;
  return defaultValue;
}

function parseIsoDayEnd(raw: string | undefined): number | null {
  if (!raw?.trim()) return null;
  const parsed = Date.parse(raw.trim());
  if (!Number.isFinite(parsed)) return null;
  return parsed;
}

/** Whether automation should run at `now` (override off-days only). */
export function isDailyTopicAutomationEnabled(
  now: Date | number | string = Date.now(),
): boolean {
  const cfg = readDailyTopicAutomationConfig(now);
  return cfg.enabled;
}

export function readDailyTopicAutomationConfig(
  now: Date | number | string = Date.now(),
): DailyTopicAutomationConfig {
  const enabledFlag = parseBool(process.env.DAILY_TOPIC_AUTOMATION_ENABLED, true);
  const untilMs = parseIsoDayEnd(process.env.DAILY_TOPIC_AUTOMATION_UNTIL);
  const at =
    typeof now === "number"
      ? now
      : typeof now === "string"
        ? Date.parse(now)
        : now.getTime();
  const beforeEnd = untilMs == null || at <= untilMs;

  const windowRaw = process.env.DAILY_TOPIC_AUTOMATION_WINDOW_DAYS?.trim();
  let windowDays = 7;
  if (windowRaw) {
    const n = Number(windowRaw);
    if (Number.isFinite(n) && n >= 1 && n <= 90) windowDays = Math.floor(n);
  }

  const gapRaw = process.env.DAILY_TOPIC_AUTOMATION_CLOSE_GAP?.trim();
  let closeRunnerUpGap = 1;
  if (gapRaw) {
    const g = Number(gapRaw);
    if (Number.isFinite(g) && g >= 0 && g <= 50) closeRunnerUpGap = Math.floor(g);
  }

  return {
    enabled: enabledFlag && beforeEnd,
    windowDays,
    closeRunnerUpGap,
  };
}