/**
 * One-time invite-a-friend prompt after a Wave ceremony completes.
 * Never re-shows once the user invites or skips (persisted flag).
 */

export const INVITE_FRIEND_LINE =
  "Know someone who'd like this? Invite a friend";

export const INVITE_FRIEND_BUTTON = "Invite a friend";

export const INVITE_FRIEND_SKIP = "Skip";

export const DEFAULT_INVITE_URL =
  "https://play.google.com/store/apps/details?id=echo.samewaveripple.app";

/**
 * After reveal + music start finish (`phase === "done"`), wait this long
 * before showing the invite so it does not land on top of the ceremony.
 */
export const INVITE_FRIEND_POST_CEREMONY_DELAY_MS = 3000;

/** Share-sheet body; `{url}` is replaced with the configured invite link. */
export const INVITE_FRIEND_SHARE_MESSAGE =
  "I've been using SameWave — anonymous photo ripples with people who share your moment. Try it: {url}";

export function inviteShareMessage(inviteUrl: string): string {
  return INVITE_FRIEND_SHARE_MESSAGE.replace("{url}", inviteUrl.trim());
}

/**
 * Wave screen: arm the post-ceremony delay only when ceremony is done, we
 * have a link, and the user has never dismissed (share or skip).
 */
export function shouldShowInviteFriendPrompt(input: {
  ceremonyDone: boolean;
  inviteUrl: string | null;
  alreadyPrompted: boolean;
}): boolean {
  if (!input.ceremonyDone) return false;
  if (input.alreadyPrompted) return false;
  const url = input.inviteUrl?.trim() ?? "";
  if (!url) return false;
  return true;
}

/**
 * Home: show only when Wave left before the delay fired (pending), link
 * present, and still never prompted. Same once-only gate as the Wave path.
 */
export function shouldShowInviteFriendOnHome(input: {
  pendingFromWave: boolean;
  inviteUrl: string | null;
  alreadyPrompted: boolean;
}): boolean {
  if (!input.pendingFromWave) return false;
  return shouldShowInviteFriendPrompt({
    ceremonyDone: true,
    inviteUrl: input.inviteUrl,
    alreadyPrompted: input.alreadyPrompted,
  });
}

/** True when leaving Wave should park the invite for the next Home visit. */
export function shouldDeferInviteFriendToHome(input: {
  delayArmed: boolean;
  alreadyShown: boolean;
  alreadyPrompted: boolean;
}): boolean {
  return input.delayArmed && !input.alreadyShown && !input.alreadyPrompted;
}

/** Normalise server / cache value; empty → null (hide prompt). */
export function parseInviteUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (!/^https?:\/\//i.test(trimmed)) return null;
  return trimmed;
}

/**
 * Older servers omit inviteUrl — use Play Store default.
 * Explicit null / empty string hides the prompt (INVITE_URL="").
 */
export function inviteUrlFromAppConfig(body: unknown): string | null {
  if (!body || typeof body !== "object") return DEFAULT_INVITE_URL;
  if (!("inviteUrl" in body)) return DEFAULT_INVITE_URL;
  return parseInviteUrl((body as { inviteUrl?: unknown }).inviteUrl);
}
