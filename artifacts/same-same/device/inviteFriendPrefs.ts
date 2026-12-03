/**
 * Persist that the invite-a-friend prompt was shown (share or skip).
 * Once true, never show again for this install/account storage.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";

const KEY = "samewave.inviteFriendPrompted.v1";

export async function readInviteFriendPrompted(): Promise<boolean> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    return raw === "1" || raw === "true";
  } catch {
    return false;
  }
}

export async function markInviteFriendPrompted(): Promise<void> {
  try {
    await AsyncStorage.setItem(KEY, "1");
  } catch {
    /* keep going — in-memory gate still applies for this session */
  }
}
