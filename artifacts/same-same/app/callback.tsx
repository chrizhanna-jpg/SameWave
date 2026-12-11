/**
 * OAuth / SSO return path.
 *
 * Production Android redirects to `echo.samewaveripple.app://callback` (and
 * Expo Go / web use AuthSession's `…/callback`). Without this route the deep
 * link lands on `+not-found` ("Nothing here") right after Google sign-in.
 *
 * AuthSession + Clerk's `startSSOFlow` still complete the session; this screen
 * only finishes the browser handoff and sends the person into the normal
 * signed-in gate (starting → home / country).
 */
import { useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import React, { useEffect, useRef } from "react";

import { Waiting } from "@/components/Waiting";
import { signedInGatePath } from "@/core/authGate";
import { useAppState } from "@/state/AppState";
import { useSession } from "@/state/session";

WebBrowser.maybeCompleteAuthSession();

export const OAUTH_CALLBACK_FALLBACK_MS = 4_000;

/** Survives remounts so callback ↔ sign-in ↔ starting cannot flash in a loop. */
let callbackNavigationDone = false;

export default function OAuthCallbackScreen() {
  const router = useRouter();
  const session = useSession();
  const app = useAppState();
  const sent = useRef(false);
  const statusRef = useRef(session.status);
  statusRef.current = session.status;

  const signedInDestination = () =>
    signedInGatePath({ ready: app.ready, country: app.country });

  useEffect(() => {
    if (session.status === "signedOut") {
      callbackNavigationDone = false;
      sent.current = false;
    }
  }, [session.status]);

  useEffect(() => {
    if (sent.current || callbackNavigationDone) return;

    if (session.status === "signedIn") {
      sent.current = true;
      callbackNavigationDone = true;
      router.replace(signedInDestination());
      return;
    }

    if (session.status === "loading") {
      const timer = setTimeout(() => {
        if (sent.current || callbackNavigationDone) return;
        sent.current = true;
        callbackNavigationDone = true;
        // Clerk may still be finishing setActive — land on a gate route that exists in the stack.
        router.replace(signedInDestination());
      }, OAUTH_CALLBACK_FALLBACK_MS);
      return () => clearTimeout(timer);
    }

    if (session.status === "signedOut" || session.status === "unavailable") {
      // Brief grace for setActive to land after the browser closes.
      const timer = setTimeout(() => {
        if (sent.current || callbackNavigationDone) return;
        if (statusRef.current === "signedIn") return;
        sent.current = true;
        callbackNavigationDone = true;
        router.replace("/sign-in");
      }, OAUTH_CALLBACK_FALLBACK_MS);
      return () => clearTimeout(timer);
    }

    return undefined;
  }, [app.country, app.ready, session.status, router]);

  return <Waiting message="Signing you in…" />;
}
