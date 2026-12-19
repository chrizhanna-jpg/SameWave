import { useRouter } from "expo-router";
import React, { useEffect } from "react";

import { Waiting } from "@/components/Waiting";
import { signedInGatePath } from "@/core/authGate";
import { useAppState } from "@/state/AppState";
import { useSession } from "@/state/session";

/**
 * Legacy deep link — home country is collected on first Planet tab visit.
 * Never bounce signed-out users through /starting (that caused a redirect loop on web).
 */
export default function CountryScreen() {
  const router = useRouter();
  const session = useSession();
  const { ready, country } = useAppState();

  useEffect(() => {
    if (session.status !== "signedIn") {
      router.replace("/sign-in");
      return;
    }
    router.replace(signedInGatePath({ ready, country }));
  }, [session.status, ready, country, router]);

  return (
    <Waiting
      message="Loading your account…"
      detail="Fetching your profile from SameWave."
    />
  );
}