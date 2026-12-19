import AsyncStorage from "@react-native-async-storage/async-storage";

const HIDE_KEY = "samewave.homeWelcome.hide.v1";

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