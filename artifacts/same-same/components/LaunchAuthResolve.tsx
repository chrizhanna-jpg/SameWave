import { usePathname, useRouter } from "expo-router";
import React, { useEffect, useRef } from "react";

import { CLERK_LOADING_RESOLVE_MS, isAuthPublicPath } from "@/core/gateRoutes";
import { isOAuthFlowInFlight, resetCallbackNavigationLock } from "@/core/oauthSignIn";
import { uiShotsBuildEnabled } from "@/core/uiShots";
import { useSession } from "@/state/session";

/**
 * Never leave launch on a stale Clerk handshake. After a bounded wait, clear
 * partial session state and route to sign-in so Stack.Protected can render.
 */
export function LaunchAuthResolve() {
  const session = useSession();
  const router = useRouter();
  const pathname = usePathname();
  const loadingStarted = useRef<number | null>(null);
  const statusRef = useRef(session.status);
  statusRef.current = session.status;

  useEffect(() => {
    if (uiShotsBuildEnabled()) return;
    if (session.wakingServer) return;
    if (isAuthPublicPath(pathname) && pathname !== "/sign-in") return;
    if (isOAuthFlowInFlight()) return;

    if (session.status !== "loading") {
      loadingStarted.current = null;
      return;
    }

    if (loadingStarted.current == null) {
      loadingStarted.current = Date.now();
    }

    const timer = setTimeout(() => {
      if (statusRef.current !== "loading") return;
      if (isOAuthFlowInFlight()) return;
      resetCallbackNavigationLock();
      void session.signOut().finally(() => {
        router.replace("/sign-in");
      });
    }, CLERK_LOADING_RESOLVE_MS);

    return () => clearTimeout(timer);
  }, [session.status, session.wakingServer, session.signOut, router, pathname]);

  return null;
}