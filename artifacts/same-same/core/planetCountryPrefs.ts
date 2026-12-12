import { accountKey, readJson, writeJson } from "@/device/storage";

const FOCUS_DONE_KEY = "planetHomeFocusDone";

/** One-time post-pick map centre on Planet — never repeat after first home country set. */
export async function readPlanetHomeFocusDone(accountId: string): Promise<boolean> {
  return readJson(accountKey(accountId, FOCUS_DONE_KEY), false);
}

export async function markPlanetHomeFocusDone(accountId: string): Promise<void> {
  await writeJson(accountKey(accountId, FOCUS_DONE_KEY), true);
}