/**
 * Who may promote / dismiss Something else topic suggestions.
 *
 * Preferred: individual web moderator session (MODERATOR_ACCOUNTS cookie).
 * Also accepted:
 *   - Clerk user id listed in MODERATOR_USER_IDS (app),
 *   - X-Admin-Token matching BACKFILL_ADMIN_TOKEN (break-glass ops only;
 *     the HTML dashboard does not use a shared token login).
 *
 * Fail-closed: if none match, the request is forbidden.
 */
import type { Request, Response } from "express";
import { getAuth } from "@clerk/express";
import {
  moderatorUsernameFromRequest,
  readModeratorSession,
} from "./moderationAuth";
import { resolveUserFromRequest } from "./users";

export function adminTokenMatches(req: Request): boolean {
  const adminToken = process.env.BACKFILL_ADMIN_TOKEN?.trim();
  const provided = req.header("x-admin-token")?.trim();
  return Boolean(adminToken && provided && provided === adminToken);
}

export function moderatorUserIdSet(): Set<string> {
  const raw = process.env.MODERATOR_USER_IDS ?? "";
  return new Set(
    raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
  );
}

export function isModeratorAuthId(authId: string | null | undefined): boolean {
  if (!authId) return false;
  return moderatorUserIdSet().has(authId);
}

/** Clerk auth id from the request when Clerk middleware is mounted. */
export function requestAuthId(req: Request): string | null {
  if (!process.env.CLERK_SECRET_KEY?.trim()) return null;
  try {
    return getAuth(req)?.userId ?? null;
  } catch {
    return null;
  }
}

/** True when this request may run topic-suggestion maintenance. */
export async function isModeratorRequest(req: Request): Promise<boolean> {
  if (readModeratorSession(req)) return true;
  if (adminTokenMatches(req)) return true;
  const authId = requestAuthId(req);
  if (isModeratorAuthId(authId)) return true;
  const user = await resolveUserFromRequest(req).catch(() => null);
  return isModeratorAuthId(user?.authId ?? null);
}

/** Sends 403 and returns true when the caller is not a moderator. */
export async function rejectIfNotModerator(
  req: Request,
  res: Response,
): Promise<boolean> {
  if (await isModeratorRequest(req)) {
    const sessionUser = moderatorUsernameFromRequest(req);
    if (sessionUser) {
      (req as Request & { moderatorUsername?: string }).moderatorUsername =
        sessionUser;
    }
    return false;
  }
  res.status(403).json({ error: "forbidden — moderators only" });
  return true;
}
