/**
 * When the RECEIVER opens an incoming Ripple or Wave, they must hear the same
 * ceremony cues the sender already heard — independent of reduce-motion /
 * Remove animations, and independent of WaveArrivalHost auto-open (#67).
 *
 * Pure decisions live here so unit tests cover reopen + reduce-motion without
 * mounting Expo Audio.
 */

/** Wave screen: play swoosh + feeling songs even when visuals jump to done. */
export function shouldPlayWaveCeremonyAudio(input: {
  /** Accessibility answered (useMotionPreference.ready). */
  motionReady: boolean;
  /** Ceremony visuals already claimed this wave id this mount. */
  ceremonyClaimed: boolean;
  /** Reduce-motion path just finished without the timed splash. */
  reducedSkipVisuals: boolean;
}): boolean {
  if (!input.motionReady) return false;
  // First claim of the ceremony (full or reduced) always plays audio.
  if (!input.ceremonyClaimed) return true;
  // Late reduce-motion flip after timers were cancelled: still play once.
  if (input.reducedSkipVisuals) return true;
  return false;
}

/** Match inbox (Make a wave): play a receive cue when the screen opens. */
export function shouldPlayRippleReceiveCue(input: {
  offerId: string | null | undefined;
  /** Already played for this offerId this mount. */
  alreadyPlayedForOfferId: string | null | undefined;
}): boolean {
  const id = input.offerId?.trim() || "";
  if (!id) return false;
  return id !== (input.alreadyPlayedForOfferId?.trim() || "");
}

/**
 * Prefer loaded WaveDetail vibe; fall back to the Wave card emotion so the
 * receiver is not silent while getWaveDetail is still in flight.
 */
export function ceremonyVibeIdForSide(input: {
  detailVibe: string | null | undefined;
  waveEmotion: string | null | undefined;
}): string | null {
  const fromDetail = input.detailVibe?.trim() || "";
  if (fromDetail) return fromDetail;
  const fromWave = input.waveEmotion?.trim() || "";
  return fromWave || null;
}
