/**
 * Expo Router leaves / paths that belong behind the signed-in `inApp` guard.
 * Cold starts can restore these while Clerk is still loading or after a failed
 * sign-in — Stack.Protected then renders an empty shell (scene + blank Frost).
 */

/** Tab and main-app screen segment names from `app/` and `app/(tabs)/`. */
export const IN_APP_SEGMENT_LEAVES = new Set([
  "(tabs)",
  "home",
  "ripple",
  "waves",
  "map",
  "index",
  "capture",
  "compose",
  "match",
  "account",
  "topic-review",
  "change-country",
  "echo-pair",
  "wave",
]);

export function isInAppSegmentLeaf(leaf: string | null | undefined): boolean {
  if (!leaf) return false;
  return IN_APP_SEGMENT_LEAVES.has(leaf);
}

/** OAuth and sign-in routes — must never be replaced by GateRedirect during loading. */
export function isAuthPublicPath(pathname: string): boolean {
  if (!pathname) return false;
  if (pathname === "/sign-in" || pathname === "/starting" || pathname === "/country") return true;
  if (pathname === "/callback" || pathname.startsWith("/callback")) return true;
  if (pathname.includes("sso-callback")) return true;
  if (pathname === "/how-it-works") return true;
  return false;
}

/** Path prefixes that require a signed-in, booted session (not callback / sign-in). */
export function isBlockedInAppPath(pathname: string): boolean {
  if (!pathname || isAuthPublicPath(pathname)) {
    return false;
  }
  if (pathname === "/" || pathname === "/home") return true;
  if (pathname.startsWith("/(tabs)") || pathname.startsWith("/(tabs)/")) return true;
  if (pathname.startsWith("/capture") || pathname.startsWith("/compose")) return true;
  if (pathname.startsWith("/match")) return true;
  if (pathname.startsWith("/account")) return true;
  if (pathname.startsWith("/wave/")) return true;
  if (pathname.startsWith("/topic-review") || pathname.startsWith("/change-country")) return true;
  if (pathname.startsWith("/echo-pair")) return true;
  return false;
}

/** Clerk `isLoaded` false — after server wake + OAuth, not during clerk-config. */
export const CLERK_LOADING_RESOLVE_MS = 45_000;