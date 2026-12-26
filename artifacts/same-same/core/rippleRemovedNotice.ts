import { apiOrigin } from "@/config/env";
import { RIPPLE_REMOVED_NOTICE_MESSAGE } from "./rippleRemovedNoticeMessage";
import {
  clearDemoRippleRemovedNotice,
  peekDemoRippleRemovedNotice,
  subscribeDemoRippleRemovedNotice,
} from "./demoInbox";

export { RIPPLE_REMOVED_NOTICE_MESSAGE };

export const BUILD_95_NOTICE_AUTH_MARKER = "samewave-build-95-auth-headers";

export type RippleRemovedNoticeState = {
  pending: boolean;
  message: string;
};

type GetToken = (options?: { fresh?: boolean }) => Promise<string | null>;

const listeners = new Set<() => void>();
let lastFetchAt = 0;
let cached: RippleRemovedNoticeState = {
  pending: false,
  message: RIPPLE_REMOVED_NOTICE_MESSAGE,
};

export function subscribeRippleRemovedNotice(listener: () => void): () => void {
  listeners.add(listener);
  const unsubDemo = subscribeDemoRippleRemovedNotice(() => {
    if (peekDemoRippleRemovedNotice()) {
      cached = { pending: true, message: RIPPLE_REMOVED_NOTICE_MESSAGE };
      listener();
    }
  });
  return () => {
    listeners.delete(listener);
    unsubDemo();
  };
}

function emit(): void {
  listeners.forEach((l) => l());
}

export function peekRippleRemovedNotice(): RippleRemovedNoticeState {
  if (peekDemoRippleRemovedNotice()) {
    return { pending: true, message: RIPPLE_REMOVED_NOTICE_MESSAGE };
  }
  return cached;
}

async function authedNoticeFetch(
  path: string,
  getToken: GetToken,
  init: RequestInit,
  fresh: boolean,
): Promise<Response> {
  const token = await getToken({ fresh }).catch(() => null);
  const headers: Record<string, string> = {
    Accept: "application/json",
    ...(init.headers as Record<string, string> | undefined),
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  return fetch(`${apiOrigin()}${path}`, {
    ...init,
    cache: "no-store",
    headers,
  });
}

/** Refresh from API (and demo flag). Never throws. */
export async function refreshRippleRemovedNotice(
  getToken?: GetToken,
): Promise<RippleRemovedNoticeState> {
  const demoPending = peekDemoRippleRemovedNotice();
  if (demoPending) {
    cached = { pending: true, message: RIPPLE_REMOVED_NOTICE_MESSAGE };
    emit();
    return cached;
  }
  if (!getToken) return cached;
  const now = Date.now();
  if (now - lastFetchAt < 1500 && cached.pending) return cached;
  lastFetchAt = now;
  try {
    let response = await authedNoticeFetch(
      "/api/notices/ripple-removed",
      getToken,
      { method: "GET" },
      false,
    );
    if (response.status === 401) {
      response = await authedNoticeFetch(
        "/api/notices/ripple-removed",
        getToken,
        { method: "GET" },
        true,
      );
    }
    if (!response.ok) return cached;
    const body = (await response.json()) as {
      pending?: boolean;
      message?: string;
    };
    cached = {
      pending: body.pending === true,
      message:
        typeof body.message === "string" && body.message.trim()
          ? body.message.trim()
          : RIPPLE_REMOVED_NOTICE_MESSAGE,
    };
    emit();
    return cached;
  } catch {
    return cached;
  }
}

export async function dismissRippleRemovedNotice(
  getToken?: GetToken,
): Promise<void> {
  if (peekDemoRippleRemovedNotice()) {
    clearDemoRippleRemovedNotice();
    cached = { pending: false, message: RIPPLE_REMOVED_NOTICE_MESSAGE };
    emit();
    return;
  }
  try {
    if (getToken) {
      let response = await authedNoticeFetch(
        "/api/notices/ripple-removed/ack",
        getToken,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: "{}",
        },
        false,
      );
      if (response.status === 401) {
        await authedNoticeFetch(
          "/api/notices/ripple-removed/ack",
          getToken,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: "{}",
          },
          true,
        );
      }
    }
  } catch {
    // Dismiss locally anyway.
  }
  cached = { pending: false, message: RIPPLE_REMOVED_NOTICE_MESSAGE };
  emit();
}
