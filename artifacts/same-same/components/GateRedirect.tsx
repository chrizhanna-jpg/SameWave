import { usePathname, useRouter, useSegments } from "expo-router";
import React, { useEffect, useRef } from "react";

import { signedInGatePath } from "@/core/authGate";
import { isAuthPublicPath, isBlockedInAppPath, isInAppSegmentLeaf } from "@/core/gateRoutes";
import { uiShotsBuildEnabled } from "@/core/uiShots";
import { useAppState } from "@/state/AppState";
import { useSession } from "@/state/session";

/** Routes that manage their own post-auth navigation. */
const SIGNED_IN_PUBLIC = new Set(["callback", "how-it-works", "+not-found"]);

/**
 * After OAuth, email code, or guard flips, keep the focused route on the active
 * gate. Without this, expo-router can sit on `/home` behind Stack.Protected
 * `inApp` and render an empty waiting shell (mountain + empty Frost pill).
 */
export function GateRedirect() {
  const router = useRouter();
  const segments = useSegments();
  const pathname = usePathname();
  const session = useSession();
  const { ready, country } = useAppState();
  const lastTarget = useRef<string | null>(null);

  useEffect(() => {
    if (uiShotsBuildEnabled()) return;

    const leaf = segments[segments.length - 1];
    const leafStr = typeof leaf === "string" ? leaf : null;
    const onBlockedInApp =
      isBlockedInAppPath(pathname) || isInAppSegmentLeaf(leafStr);

    if (isAuthPublicPath(pathname) || (leafStr && SIGNED_IN_PUBLIC.has(leafStr))) {
      lastTarget.current = null;
      return;
    }

    if (session.status !== "signedIn") {
      const onSignIn = pathname === "/sign-in" || leafStr === "sign-in";
      if (onSignIn) {
        lastTarget.current = "/sign-in";
        return;
      }
      if (!onBlockedInApp && pathname !== "/" && leafStr) {
        lastTarget.current = null;
        return;
      }
      const signIn = "/sign-in" as const;
      if (lastTarget.current === signIn) return;
      lastTarget.current = signIn;
      router.replace(signIn);
      return;
    }

    const inApp = ready && country === "known";
    const target = signedInGatePath({ ready, country });
    const targetLeaf = target === "/home" ? "home" : target.slice(1);

    if (inApp) {
      if (leafStr === "starting" || leafStr === "country" || leafStr === "sign-in") {
        const home = "/home" as const;
        if (lastTarget.current === home) return;
        lastTarget.current = home;
        router.replace(home);
      }
      return;
    }

    if (leafStr && SIGNED_IN_PUBLIC.has(leafStr)) return;

    const onCorrectLeaf = leafStr === targetLeaf;
    const onCorrectPath = pathname === target || (target === "/home" && pathname === "/");
    if (onCorrectLeaf || onCorrectPath) {
      lastTarget.current = target;
      return;
    }
    if (onBlockedInApp || !leafStr) {
      if (lastTarget.current === target) return;
      lastTarget.current = target;
      router.replace(target);
    }
  }, [session.status, ready, country, segments, pathname, router]);

  return null;
}