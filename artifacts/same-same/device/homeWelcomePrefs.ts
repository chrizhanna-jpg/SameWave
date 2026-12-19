import AsyncStorage from "@react-native-async-storage/async-storage";

const HIDE_KEY = "samewave.homeWelcome.hide.v1";

/** Set only when "Don't show again" is on — avoids a flash before AsyncStorage on hide. */
let dismissedThisSession = false;

export function wasHomeWelcomeDismissedThisSession(): boolean {
  return dismissedThisSession;
}

export function markHomeWelcomeDismissedThisSession(): void {
  dismissedThisSession = true;
}

export async function readHomeWelcomeHidden(): Promise<boolean> {
  try {
    const raw = await AsyncStorage.getItem(HIDE_KEY);
    return raw === "1" || raw === "true";
  } catch {
    return false;
  }
}

export async function setHomeWelcomeHidden(hidden: boolean): Promise<void> {
  try {
    if (hidden) await AsyncStorage.setItem(HIDE_KEY, "1");
    else await AsyncStorage.removeItem(HIDE_KEY);
  } catch {
    /* best-effort */
  }
}