import { usePathname, useRouter, useSegments } from "expo-router";
import React, { useEffect, useRef } from "react";

import { signedInGatePath, signedInOnCorrectGate } from "@/core/authGate";
import { isAuthPublicPath, isBlockedInAppPath, isInAppSegmentLeaf } from "@/core/gateRoutes";
import { postSignInBootstrapPending } from "@/core/postSignInBootstrap";
import { uiShotsBuildEnabled } from "@/core/uiShots";
import { useAppState } from "@/state/AppState";
import { useSession } from "@/state/session";

/** Routes that manage their own post-auth navigation. */
const SIGNED_IN_PUBLIC = new Set(["callback", "how-it-works", "+not-found"]);

/**
 * After OAuth, email code, or guard flips, keep the focused route on the active
 * gate. Without this, expo-router can sit on `/home` or `/country` behind a
 * false Stack.Protected guard and render an empty shell (lake + blank Frost).
 */
export function GateRedirect() {
  const router = useRouter();
  const segments = useSegments();
  const pathname = usePathname();
  const session = useSession();
  const { ready, country, boot } = useAppState();
  const lastTarget = useRef<string | null>(null);

  useEffect(() => {
    if (uiShotsBuildEnabled()) return;

    const leaf = segments[segments.length - 1];
    const leafStr = typeof leaf === "string" ? leaf : null;
    const onBlockedInApp =
      isBlockedInAppPath(pathname) || isInAppSegmentLeaf(leafStr);

    if (session.status !== "signedIn") {
      const onSignIn = pathname === "/sign-in" || leafStr === "sign-in";
      if (onSignIn) {
        lastTarget.current = "/sign-in";
        return;
      }
      if (
        isAuthPublicPath(pathname) ||
        (leafStr && SIGNED_IN_PUBLIC.has(leafStr))
      ) {
        lastTarget.current = null;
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

    const bootstrapPending = postSignInBootstrapPending({
      signedIn: true,
      ready,
      country,
      boot,
    });
    if (bootstrapPending) {
      if (leafStr && SIGNED_IN_PUBLIC.has(leafStr)) return;
      const pin = "/starting" as const;
      if (pathname === pin || leafStr === "starting") {
        lastTarget.current = pin;
        return;
      }
      if (lastTarget.current === pin) return;
      lastTarget.current = pin;
      router.replace(pin);
      return;
    }

    const inApp = ready;
    const target = signedInGatePath({ ready, country });

    if (inApp) {
      if (leafStr === "starting" || leafStr === "sign-in") {
        const home = "/home" as const;
        if (lastTarget.current === home) return;
        lastTarget.current = home;
        router.replace(home);
      }
      return;
    }

    if (leafStr && SIGNED_IN_PUBLIC.has(leafStr)) return;

    if (
      signedInOnCorrectGate({
        ready,
        country,
        pathname: pathname ?? "",
        leaf: leafStr,
      })
    ) {
      lastTarget.current = target;
      return;
    }

    const mustReroute =
      onBlockedInApp ||
      !leafStr ||
      isAuthPublicPath(pathname ?? "") ||
      isInAppSegmentLeaf(leafStr);

    if (mustReroute) {
      if (lastTarget.current === target) return;
      lastTarget.current = target;
      router.replace(target);
    }
  }, [session.status, ready, country, boot, segments, pathname, router]);

  return null;
}