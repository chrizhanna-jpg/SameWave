import { useRouter, useSegments } from "expo-router";
import React, { useEffect, useRef } from "react";

import { signedInGatePath } from "@/core/authGate";
import { uiShotsBuildEnabled } from "@/core/uiShots";
import { useAppState } from "@/state/AppState";
import { useSession } from "@/state/session";

const GATE_SEGMENTS = new Set(["starting", "country", "sign-in", "callback"]);

/**
 * After OAuth or guard flips, keep the focused route inside the active gate.
 * Without this, `router.replace("/")` → `/home` targets screens behind
 * Stack.Protected `inApp` and the stack can render an empty waiting shell.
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
    if (typeof leaf !== "string" || !GATE_SEGMENTS.has(leaf)) return;

    const target = signedInGatePath({ ready, country });
    if (lastTarget.current === target) return;
    lastTarget.current = target;
    router.replace(target);
  }, [session.status, ready, country, segments, router]);

  return null;
}