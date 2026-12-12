import { useRouter } from "expo-router";
import React, { useEffect, useRef } from "react";

import { CLERK_LOADING_RESOLVE_MS } from "@/core/gateRoutes";
import { resetCallbackNavigationLock } from "@/core/oauthSignIn";
import { uiShotsBuildEnabled } from "@/core/uiShots";
import { useSession } from "@/state/session";

/**
 * Never leave launch on a stale Clerk handshake. After a bounded wait, clear
 * partial session state and route to sign-in so Stack.Protected can render.
 */
export function LaunchAuthResolve() {
  const session = useSession();
  const router = useRouter();
  const loadingStarted = useRef<number | null>(null);
  const statusRef = useRef(session.status);
  statusRef.current = session.status;

  useEffect(() => {
    if (uiShotsBuildEnabled()) return;

    if (session.status !== "loading") {
      loadingStarted.current = null;
      return;
    }

    if (loadingStarted.current == null) {
      loadingStarted.current = Date.now();
    }

    const timer = setTimeout(() => {
      if (statusRef.current !== "loading") return;
      resetCallbackNavigationLock();
      void session.signOut().finally(() => {
        router.replace("/sign-in");
      });
    }, CLERK_LOADING_RESOLVE_MS);

    return () => clearTimeout(timer);
  }, [session.status, session.signOut, router]);

  return null;
}