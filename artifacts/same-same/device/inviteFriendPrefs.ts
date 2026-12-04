/**
 * Persist that the invite-a-friend prompt was shown (share or skip).
 * Once true, never show again for this install/account storage.
 *
 * If the user leaves Wave before the post-ceremony delay fires, set the
 * pending-home flag so Home can show it once (still gated by prompted).
 */
import AsyncStorage from "@react-native-async-storage/async-storage";

const PROMPTED_KEY = "samewave.inviteFriendPrompted.v1";
const PENDING_HOME_KEY = "samewave.inviteFriendPendingHome.v1";

export async function readInviteFriendPrompted(): Promise<boolean> {
  try {
    const raw = await AsyncStorage.getItem(PROMPTED_KEY);
    return raw === "1" || raw === "true";
  } catch {
    return false;
  }
}

export async function markInviteFriendPrompted(): Promise<void> {
  try {
    await AsyncStorage.setItem(PROMPTED_KEY, "1");
    await AsyncStorage.removeItem(PENDING_HOME_KEY);
  } catch {
    /* keep going — in-memory gate still applies for this session */
  }
}

export async function readInviteFriendPendingHome(): Promise<boolean> {
  try {
    const raw = await AsyncStorage.getItem(PENDING_HOME_KEY);
    return raw === "1" || raw === "true";
  } catch {
    return false;
  }
}

/** Wave left before the delayed prompt appeared — show on next Home. */
export async function markInviteFriendPendingHome(): Promise<void> {
  try {
    const prompted = await AsyncStorage.getItem(PROMPTED_KEY);
    if (prompted === "1" || prompted === "true") return;
    await AsyncStorage.setItem(PENDING_HOME_KEY, "1");
  } catch {
    /* best-effort */
  }
}

export async function clearInviteFriendPendingHome(): Promise<void> {
  try {
    await AsyncStorage.removeItem(PENDING_HOME_KEY);
  } catch {
    /* ignore */
  }
}
