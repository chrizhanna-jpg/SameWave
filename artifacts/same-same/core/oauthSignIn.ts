import type { SetActive, SignInResource, SignUpResource } from "@clerk/shared/types";
import * as Linking from "expo-linking";
import { Platform } from "react-native";
import type * as WebBrowser from "expo-web-browser";

/** Grace window for setActive / Android redirect races after the OAuth browser closes. */
export const OAUTH_CALLBACK_FALLBACK_MS = 4_000;

/** True while sign-in.tsx is awaiting startSSOFlow (callback should not bail early). */
let oauthFlowInFlight = false;

/** Survives callback remounts; sign-in resets at the start of each Google attempt. */
let callbackNavigationDone = false;

export function markOAuthFlowStarted(): void {
  oauthFlowInFlight = true;
  callbackNavigationDone = false;
}

export function markOAuthFlowFinished(): void {
  oauthFlowInFlight = false;
}

export function isOAuthFlowInFlight(): boolean {
  return oauthFlowInFlight;
}

/** One-shot escape from callback → sign-in to stop redirect loops (not used on signed-in success). */
export function claimCallbackSignInRedirect(): boolean {
  if (callbackNavigationDone) return false;
  callbackNavigationDone = true;
  return true;
}

export function resetCallbackNavigationLock(): void {
  callbackNavigationDone = false;
}

export type SsoFlowResult = {
  createdSessionId: string | null;
  setActive?: SetActive;
  signIn?: SignInResource;
  signUp?: SignUpResource;
  authSessionResult: WebBrowser.WebBrowserAuthSessionResult | null;
};

/** Android Custom Tabs: AppState "dismiss" can win Promise.race before Linking fires. */
export function waitForOAuthRedirectUrl(redirectUrl: string, timeoutMs = OAUTH_CALLBACK_FALLBACK_MS) {
  return new Promise<string | null>((resolve) => {
    let settled = false;
    const finish = (url: string | null) => {
      if (settled) return;
      settled = true;
      subscription.remove();
      clearTimeout(timer);
      resolve(url);
    };
    const tryUrl = (url: string | null | undefined) => {
      if (url && url.startsWith(redirectUrl)) finish(url);
    };
    void Linking.getInitialURL().then((url) => tryUrl(url));
    const subscription = Linking.addEventListener("url", ({ url }) => tryUrl(url));
    const timer = setTimeout(() => finish(null), timeoutMs);
  });
}

/**
 * Finish Clerk after the browser returns. Handles Android redirect races and sign-up transfer.
 * @returns true when a session was activated.
 */
export async function completeOAuthSession(
  flow: SsoFlowResult,
  redirectUrl: string,
  activate: SetActive | undefined,
): Promise<boolean> {
  const { signIn, signUp } = flow;
  if (flow.createdSessionId && activate) {
    await activate({ session: flow.createdSessionId });
    return true;
  }

  let redirect =
    flow.authSessionResult?.type === "success" && flow.authSessionResult.url
      ? flow.authSessionResult.url
      : null;

  if (!redirect && flow.authSessionResult?.type === "dismiss" && Platform.OS === "android") {
    redirect = await waitForOAuthRedirectUrl(redirectUrl);
  }

  if (!redirect || !signIn) return false;

  const rotatingTokenNonce = new URL(redirect).searchParams.get("rotating_token_nonce") ?? "";
  await signIn.reload({ rotatingTokenNonce });
  if (signIn.firstFactorVerification.status === "transferable" && signUp) {
    await signUp.create({ transfer: true });
  }
  const sessionId = signUp?.createdSessionId ?? signIn.createdSessionId ?? null;
  if (sessionId && activate) {
    await activate({ session: sessionId });
    return true;
  }
  return false;
}