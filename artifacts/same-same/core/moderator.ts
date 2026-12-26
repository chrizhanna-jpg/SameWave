/**
 * Topic-suggestion maintenance is moderators-only.
 *
 * Recognised as a moderator when:
 *   1. GET /users/me reports isModerator (Clerk id in server MODERATOR_USER_IDS), or
 *   2. A verified owner admin token is stored (X-Admin-Token = BACKFILL_ADMIN_TOKEN), or
 *   3. UI_SHOTS preview builds (local demos only — never production).
 *
 * Promote / merge / leave MUST call requireTopicModerator() before mutating
 * the queue, and the server re-checks on /api/catalog/topic-suggestions/*.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";

import { apiOrigin } from "@/config/env";
import { uiShotsBuildEnabled } from "@/core/uiShots";

const ADMIN_TOKEN_KEY = "sw2:device:moderatorAdminToken";

type Listener = () => void;
const listeners = new Set<Listener>();

let serverModerator: boolean | null = null;
let adminTokenVerified: boolean | null = null;
let cachedAdminToken: string | null = null;

function publish() {
  for (const listener of listeners) listener();
}

export function subscribeModerator(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Optimistic UI — may be stale until refreshModeratorStatus runs. */
export function isTopicModeratorCached(): boolean {
  if (uiShotsBuildEnabled()) return true;
  return serverModerator === true || adminTokenVerified === true;
}

export async function readStoredAdminToken(): Promise<string | null> {
  if (cachedAdminToken !== null) return cachedAdminToken || null;
  try {
    cachedAdminToken = (await AsyncStorage.getItem(ADMIN_TOKEN_KEY)) ?? "";
  } catch {
    cachedAdminToken = "";
  }
  return cachedAdminToken || null;
}

export async function clearModeratorAdminToken(): Promise<void> {
  cachedAdminToken = "";
  adminTokenVerified = false;
  try {
    await AsyncStorage.removeItem(ADMIN_TOKEN_KEY);
  } catch {
    /* ignore */
  }
  publish();
}

/**
 * Store and verify an owner admin token against GET /api/admin/stats.
 * On success this device may run topic promote/dismiss with X-Admin-Token.
 */
export async function unlockModeratorWithAdminToken(rawToken: string): Promise<boolean> {
  const token = rawToken.trim();
  if (!token) {
    await clearModeratorAdminToken();
    return false;
  }
  const origin = apiOrigin().replace(/\/+$/, "");
  const response = await fetch(`${origin}/api/admin/stats`, {
    method: "GET",
    headers: {
      Accept: "application/json",
      "X-Admin-Token": token,
    },
  });
  if (!response.ok) {
    adminTokenVerified = false;
    publish();
    return false;
  }
  cachedAdminToken = token;
  adminTokenVerified = true;
  try {
    await AsyncStorage.setItem(ADMIN_TOKEN_KEY, token);
  } catch {
    /* keep in-memory */
  }
  publish();
  return true;
}

/**
 * Refresh moderator status from the API (Clerk allowlist) and re-verify any
 * stored admin token. Call on Account / Topic review focus.
 */
export async function refreshModeratorStatus(options: {
  getToken: (opts?: { fresh?: boolean }) => Promise<string | null>;
}): Promise<boolean> {
  if (uiShotsBuildEnabled()) {
    serverModerator = true;
    publish();
    return true;
  }

  let viaUser = false;
  try {
    let bearer = await options.getToken();
    if (bearer) {
      const origin = apiOrigin().replace(/\/+$/, "");
      let response = await fetch(`${origin}/api/users/me`, {
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${bearer}`,
        },
      });
      if (response.status === 401) {
        bearer = await options.getToken({ fresh: true });
        if (bearer) {
          response = await fetch(`${origin}/api/users/me`, {
            headers: {
              Accept: "application/json",
              Authorization: `Bearer ${bearer}`,
            },
          });
        }
      }
      if (response.ok) {
        const body = (await response.json()) as { isModerator?: unknown };
        viaUser = body.isModerator === true;
      }
    }
  } catch {
    viaUser = false;
  }
  serverModerator = viaUser;

  const token = await readStoredAdminToken();
  if (token) {
    try {
      const origin = apiOrigin().replace(/\/+$/, "");
      const response = await fetch(`${origin}/api/admin/stats`, {
        headers: { Accept: "application/json", "X-Admin-Token": token },
      });
      adminTokenVerified = response.ok;
      if (!response.ok) await clearModeratorAdminToken();
    } catch {
      adminTokenVerified = false;
    }
  } else {
    adminTokenVerified = false;
  }

  const ok = isTopicModeratorCached();
  publish();
  return ok;
}

export class NotTopicModeratorError extends Error {
  constructor(message = "Only moderators can review topic suggestions") {
    super(message);
    this.name = "NotTopicModeratorError";
  }
}

/** Throws unless this session may promote / merge / leave. */
export async function requireTopicModerator(options?: {
  getToken?: (opts?: { fresh?: boolean }) => Promise<string | null>;
}): Promise<void> {
  if (uiShotsBuildEnabled()) return;
  if (isTopicModeratorCached()) return;
  if (options?.getToken) {
    const ok = await refreshModeratorStatus({ getToken: options.getToken });
    if (ok) return;
  }
  throw new NotTopicModeratorError();
}

/** Headers for moderator-only catalog calls (admin token when unlocked). */
export async function moderatorRequestHeaders(
  bearer: string | null,
): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    Accept: "application/json",
    "Content-Type": "application/json",
  };
  if (bearer) headers.Authorization = `Bearer ${bearer}`;
  const token = await readStoredAdminToken();
  if (token && adminTokenVerified !== false) {
    headers["X-Admin-Token"] = token;
  }
  return headers;
}
