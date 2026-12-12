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

/** Path prefixes that require a signed-in, booted session (not callback / sign-in). */
export function isBlockedInAppPath(pathname: string): boolean {
  if (!pathname || pathname === "/sign-in" || pathname === "/starting" || pathname === "/country") {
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

/** Clerk `isLoaded` false for longer than this → clear session and show sign-in. */
export const CLERK_LOADING_RESOLVE_MS = 12_000;