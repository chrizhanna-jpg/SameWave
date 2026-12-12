import { usePathname } from "expo-router";
import { useEffect } from "react";

import {
  setSwDiagContext,
  swDiagCommitLabel,
  swDiagEasChannel,
  swDiagEasUpdateId8,
} from "@/core/swDiag";
import { useAppState } from "@/state/AppState";
import { useSession } from "@/state/session";

/** Pushes gate/api snapshot to [SW-DIAG] console logs (no UI). */
export function SwDiagReporter() {
  const session = useSession();
  const { ready, country } = useAppState();
  const pathname = usePathname();

  useEffect(() => {
    setSwDiagContext({
      commit: swDiagCommitLabel(),
      updateId: swDiagEasUpdateId8(),
      channel: swDiagEasChannel(),
      sessionStatus: session.status,
      sessionFlags: session.wakingServer ? "wake" : session.slow ? "slow" : "",
      bootReady: ready,
      country,
      pathname: pathname || "/",
    });
  }, [
    session.status,
    session.wakingServer,
    session.slow,
    ready,
    country,
    pathname,
  ]);

  return null;
}