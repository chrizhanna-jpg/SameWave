/**
 * In-memory mute for Wave pair / ceremony feeling music.
 * Session-only — not AsyncStorage; resets when the JS runtime restarts.
 * Does not affect LaunchSplash / playWaveSwoosh.
 */

let muted = false;
const listeners = new Set<(next: boolean) => void>();

export function isWaveCeremonyMuted(): boolean {
  return muted;
}

export function setWaveCeremonyMuted(next: boolean): void {
  if (muted === next) return;
  muted = next;
  for (const listener of listeners) listener(muted);
}

export function subscribeWaveCeremonyMuted(
  listener: (next: boolean) => void,
): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Test helper — clear session mute between cases. */
export function resetWaveCeremonyMuteForTests(): void {
  muted = false;
  listeners.clear();
}
