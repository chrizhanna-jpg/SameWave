import { apiOrigin } from "@/config/env";
import { RIPPLE_REMOVED_NOTICE_MESSAGE } from "./rippleRemovedNoticeMessage";
import {
  clearDemoRippleRemovedNotice,
  peekDemoRippleRemovedNotice,
  subscribeDemoRippleRemovedNotice,
} from "./demoInbox";

export { RIPPLE_REMOVED_NOTICE_MESSAGE };

export type RippleRemovedNoticeState = {
  pending: boolean;
  message: string;
};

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

/** Refresh from API (and demo flag). Never throws. */
export async function refreshRippleRemovedNotice(): Promise<RippleRemovedNoticeState> {
  const demoPending = peekDemoRippleRemovedNotice();
  if (demoPending) {
    cached = { pending: true, message: RIPPLE_REMOVED_NOTICE_MESSAGE };
    emit();
    return cached;
  }
  const now = Date.now();
  if (now - lastFetchAt < 1500 && cached.pending) return cached;
  lastFetchAt = now;
  try {
    const response = await fetch(`${apiOrigin()}/api/notices/ripple-removed`, {
      cache: "no-store",
    });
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

export async function dismissRippleRemovedNotice(): Promise<void> {
  if (peekDemoRippleRemovedNotice()) {
    clearDemoRippleRemovedNotice();
    cached = { pending: false, message: RIPPLE_REMOVED_NOTICE_MESSAGE };
    emit();
    return;
  }
  try {
    await fetch(`${apiOrigin()}/api/notices/ripple-removed/ack`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
  } catch {
    // Dismiss locally anyway.
  }
  cached = { pending: false, message: RIPPLE_REMOVED_NOTICE_MESSAGE };
  emit();
}