import React, { useCallback, useEffect, useState } from "react";

import { Waiting } from "@/components/Waiting";
import { useAppState } from "@/state/AppState";
import { useSession } from "@/state/session";

/** Ready + country still resolving after boot finished — offer escape hatches. */
export const COUNTRY_CHECK_STUCK_MS = 30_000;

/**
 * Between Clerk sign-in and the app knowing the account (country / local
 * profile). Used to be a bare RippleRings with no escape when /users/me or
 * getToken hung after setActive.
 */
export default function StartingScreen() {
  const session = useSession();
  const { boot, bootDetail, retryBoot, ready, country } = useAppState();
  const [countryStuck, setCountryStuck] = useState(false);

  useEffect(() => {
    if (
      session.status !== "signedIn" ||
      !ready ||
      country !== "checking" ||
      boot === "loading" ||
      boot === "slow"
    ) {
      setCountryStuck(false);
      return;
    }
    const timer = setTimeout(() => setCountryStuck(true), COUNTRY_CHECK_STUCK_MS);
    return () => clearTimeout(timer);
  }, [session.status, ready, country, boot]);

  const signOut = useCallback(() => {
    void session.signOut();
  }, [session]);

  const stuckActions =
    countryStuck && session.status === "signedIn" && ready && country === "checking";

  if (boot === "failed") {
    return (
      <Waiting
        message="Couldn't finish signing in"
        detail={
          bootDetail ??
          "Check your connection. The SameWave server may be waking up — try again in a moment."
        }
        onRetry={retryBoot}
        onSignOut={signOut}
      />
    );
  }

  if (boot === "slow") {
    return (
      <Waiting
        message="Still getting ready…"
        detail={
          bootDetail ??
          "SameWave's server can take a minute to wake after it has been idle."
        }
        onRetry={retryBoot}
        onSignOut={signOut}
      />
    );
  }

  if (stuckActions) {
    return (
      <Waiting
        message="Still checking your country"
        detail="SameWave can keep going without this — try again or sign out and back in."
        onRetry={retryBoot}
        onSignOut={signOut}
      />
    );
  }

  return <Waiting message="Getting your account ready…" />;
}