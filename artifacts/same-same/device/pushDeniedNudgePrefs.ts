/**
 * Persist denied-notification nudge rate-limit across launches.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";

import {
  EMPTY_PUSH_DENIED_NUDGE,
  type PushDeniedNudgeState,
} from "@/core/pushDeniedNudge";

const KEY = "samewave.pushDeniedNudge.v1";

export async function readPushDeniedNudgeState(): Promise<PushDeniedNudgeState> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return { ...EMPTY_PUSH_DENIED_NUDGE };
    const parsed = JSON.parse(raw) as Partial<PushDeniedNudgeState>;
    const lastShownAt =
      typeof parsed.lastShownAt === "number" && Number.isFinite(parsed.lastShownAt)
        ? parsed.lastShownAt
        : null;
    const notNowCount =
      typeof parsed.notNowCount === "number" && Number.isFinite(parsed.notNowCount)
        ? Math.max(0, Math.floor(parsed.notNowCount))
        : 0;
    return { lastShownAt, notNowCount };
  } catch {
    return { ...EMPTY_PUSH_DENIED_NUDGE };
  }
}

export async function writePushDeniedNudgeState(
  state: PushDeniedNudgeState,
): Promise<void> {
  try {
    await AsyncStorage.setItem(
      KEY,
      JSON.stringify({
        lastShownAt: state.lastShownAt,
        notNowCount: state.notNowCount,
      }),
    );
  } catch {
    /* keep going */
  }
}
