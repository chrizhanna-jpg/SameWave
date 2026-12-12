/**
 * Who is using the app. The rest of the app only sees this small shape and
 * never talks to the sign-in service directly.
 *
 * Sign-in goes through Clerk with the same keys as before.
 */
import { ClerkProvider, useAuth } from "@clerk/expo";
import { tokenCache } from "@clerk/expo/token-cache";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { apiOrigin, clerkProxyUrl, clerkPublishableKey } from "@/config/env";
import { fetchClerkPublishableKeyFromApi } from "@/core/clerkBootstrap";
import { uiShotsBuildEnabled } from "@/core/uiShots";
import { withTimeout } from "@/lib/timeout";

export type SessionStatus = "loading" | "signedOut" | "signedIn" | "unavailable";

export interface Session {
  status: SessionStatus;
  /** Stable id for the signed-in account. Local data is filed under it. */
  accountId: string | null;
  /** A short-lived token for the API. `fresh` skips the cached one. */
  getToken(options?: { fresh?: boolean }): Promise<string | null>;
  signOut(): Promise<void>;
  /** True when sign-in is taking unusually long to become ready. */
  slow: boolean;
  /** True while waiting on Render / clerk-config before Clerk mounts. */
  wakingServer: boolean;
  /** Starts the sign-in service again after it failed to become ready. */
  retry(): void;
}

const SessionContext = createContext<Session | null>(null);

export function useSession(): Session {
  const session = useContext(SessionContext);
  if (!session) throw new Error("useSession must be used inside SessionProvider");
  return session;
}

const SLOW_AFTER_MS = 8000;
const WAKING_SLOW_AFTER_MS = 6_000;
/** Clerk's getToken can hang after setActive in Expo Go; never block the boot gate on it. */
const TOKEN_TIMEOUT_MS = 12_000;

function ClerkBridge({
  children,
  retry,
}: {
  children: React.ReactNode;
  retry: () => void;
}) {
  const auth = useAuth();
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    if (auth.isLoaded) {
      setSlow(false);
      return;
    }
    const timer = setTimeout(() => setSlow(true), SLOW_AFTER_MS);
    return () => clearTimeout(timer);
  }, [auth.isLoaded]);

  // Partial Clerk session after a failed OAuth / email handoff — signed in flag without an id.
  useEffect(() => {
    if (!auth.isLoaded || !auth.isSignedIn || auth.userId) return;
    void auth.signOut();
  }, [auth.isLoaded, auth.isSignedIn, auth.userId]);

  // Clerk hands out new function identities on every render; the app needs stable ones.
  const authRef = useRef(auth);
  authRef.current = auth;

  const getToken = useCallback(async (options?: { fresh?: boolean }) => {
    try {
      return await withTimeout(
        authRef.current.getToken({ skipCache: options?.fresh === true }),
        TOKEN_TIMEOUT_MS,
        "Session token timed out",
      );
    } catch (error) {
      if (__DEV__) console.warn("[session] getToken failed", error);
      return null;
    }
  }, []);

  const signOut = useCallback(async () => {
    await authRef.current.signOut();
  }, []);

  const status: SessionStatus = !auth.isLoaded
    ? "loading"
    : auth.isSignedIn
      ? "signedIn"
      : "signedOut";
  const accountId = auth.isLoaded && auth.isSignedIn ? (auth.userId ?? null) : null;

  const session = useMemo<Session>(
    () => ({ status, accountId, getToken, signOut, slow, wakingServer: false, retry }),
    [status, accountId, getToken, signOut, slow, retry],
  );

  return <SessionContext.Provider value={session}>{children}</SessionContext.Provider>;
}

function ClerkSessionProvider({ children }: { children: React.ReactNode }) {
  const bakedKey = clerkPublishableKey();
  const [publishableKey, setPublishableKey] = useState(bakedKey);
  const [attempt, setAttempt] = useState(0);
  const [keyLookupDone, setKeyLookupDone] = useState(__DEV__ || Boolean(bakedKey));
  const [wakingServer, setWakingServer] = useState(false);
  const wakingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (__DEV__) return;
    let cancelled = false;

    const clearWakingTimer = () => {
      if (wakingTimer.current) {
        clearTimeout(wakingTimer.current);
        wakingTimer.current = null;
      }
    };

    // Baked key: mount Clerk immediately; refresh from API in the background.
    if (bakedKey) {
      setKeyLookupDone(true);
      void fetchClerkPublishableKeyFromApi({
        onAttempt: () => {
          if (!cancelled) setWakingServer(false);
        },
      }).then((key) => {
        if (cancelled || !key) return;
        setPublishableKey((current) => (current === key ? current : key));
      });
      return () => {
        cancelled = true;
        clearWakingTimer();
      };
    }

    setKeyLookupDone(false);
    setWakingServer(false);
    clearWakingTimer();
    wakingTimer.current = setTimeout(() => {
      if (!cancelled) setWakingServer(true);
    }, WAKING_SLOW_AFTER_MS);

    void fetchClerkPublishableKeyFromApi({
      onAttempt: (n) => {
        if (!cancelled && n > 1) setWakingServer(true);
      },
    }).then((key) => {
      if (cancelled) return;
      clearWakingTimer();
      setWakingServer(false);
      if (key) {
        setPublishableKey(key);
        setKeyLookupDone(true);
        return;
      }
      setKeyLookupDone(true);
    });

    return () => {
      cancelled = true;
      clearWakingTimer();
    };
  }, [attempt, bakedKey]);

  const retry = useCallback(() => {
    setWakingServer(false);
    setKeyLookupDone(__DEV__ || Boolean(bakedKey));
    setAttempt((n) => n + 1);
  }, [bakedKey]);

  const missing = useMemo<Session>(
    () => ({
      status: keyLookupDone ? "unavailable" : "loading",
      accountId: null,
      getToken: async () => null,
      signOut: async () => undefined,
      slow: wakingServer,
      wakingServer,
      retry,
    }),
    [keyLookupDone, wakingServer, retry],
  );

  if (!publishableKey) {
    if (__DEV__) {
      console.warn(
        "[session] no Clerk publishable key — set EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY or check",
        `${apiOrigin()}/api/public/clerk-config`,
      );
    }
    return <SessionContext.Provider value={missing}>{children}</SessionContext.Provider>;
  }

  return (
    <ClerkProvider
      key={`${attempt}:${publishableKey}`}
      publishableKey={publishableKey}
      tokenCache={tokenCache}
      proxyUrl={clerkProxyUrl(publishableKey)}
    >
      <ClerkBridge retry={retry}>{children}</ClerkBridge>
    </ClerkProvider>
  );
}

/** Preview UI-shot builds can skip Clerk so headless screenshots stay offline-able. */
function UiShotSessionProvider({ children }: { children: React.ReactNode }) {
  const session = useMemo<Session>(
    () => ({
      status: "signedIn",
      accountId: "ui-shot",
      getToken: async () => null,
      signOut: async () => undefined,
      slow: false,
      wakingServer: false,
      retry: () => undefined,
    }),
    [],
  );
  return <SessionContext.Provider value={session}>{children}</SessionContext.Provider>;
}

export function SessionProvider({ children }: { children: React.ReactNode }) {
  // Compile-time: __DEV__ is false in production/EAS — bypass never ships hot.
  if (uiShotsBuildEnabled()) {
    return <UiShotSessionProvider>{children}</UiShotSessionProvider>;
  }
  return <ClerkSessionProvider>{children}</ClerkSessionProvider>;
}