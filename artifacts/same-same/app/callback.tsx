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
import { useSession } from "@/state/session";

WebBrowser.maybeCompleteAuthSession();

export const OAUTH_CALLBACK_FALLBACK_MS = 4_000;

/** Survives remounts so callback ↔ sign-in ↔ starting cannot flash in a loop. */
let callbackNavigationDone = false;

export default function OAuthCallbackScreen() {
  const router = useRouter();
  const session = useSession();
  const sent = useRef(false);
  const statusRef = useRef(session.status);
  statusRef.current = session.status;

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
      // Root layout Protected guards pick starting / country / tabs from here.
      router.replace("/");
      return;
    }

    if (session.status === "loading") {
      const timer = setTimeout(() => {
        if (sent.current || callbackNavigationDone) return;
        sent.current = true;
        callbackNavigationDone = true;
        // Clerk may still be finishing setActive — root layout owns the next gate.
        router.replace("/");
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
  }, [session.status, router]);

  return <Waiting message="Signing you in…" />;
}
