import AsyncStorage from "@react-native-async-storage/async-storage";

const EXPLAINED_KEY = "samewave.photoLocationRationaleExplained.v1";

export async function readPhotoLocationRationaleExplained(): Promise<boolean> {
  try {
    const raw = await AsyncStorage.getItem(EXPLAINED_KEY);
    return raw === "1" || raw === "true";
  } catch {
    return false;
  }
}

export async function markPhotoLocationRationaleExplained(): Promise<void> {
  try {
    await AsyncStorage.setItem(EXPLAINED_KEY, "1");
  } catch {
    /* best-effort */
  }
}