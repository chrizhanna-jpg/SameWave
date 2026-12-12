import { useRouter, useSegments } from "expo-router";
import React, { useEffect, useRef } from "react";

import { signedInGatePath } from "@/core/authGate";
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
  const session = useSession();
  const { ready, country } = useAppState();
  const lastTarget = useRef<string | null>(null);

  useEffect(() => {
    if (uiShotsBuildEnabled() || session.status !== "signedIn") return;
    const leaf = segments[segments.length - 1];
    if (typeof leaf !== "string") return;

    const inApp = ready && country === "known";
    const target = signedInGatePath({ ready, country });
    const targetLeaf = target === "/home" ? "home" : target.slice(1);

    if (inApp) {
      if (leaf === "starting" || leaf === "country" || leaf === "sign-in") {
        const home = "/home" as const;
        if (lastTarget.current === home) return;
        lastTarget.current = home;
        router.replace(home);
      }
      return;
    }

    if (SIGNED_IN_PUBLIC.has(leaf)) return;

    if (leaf === targetLeaf) {
      lastTarget.current = target;
      return;
    }
    if (lastTarget.current === target) return;
    lastTarget.current = target;
    router.replace(target);
  }, [session.status, ready, country, segments, router]);

  return null;
}