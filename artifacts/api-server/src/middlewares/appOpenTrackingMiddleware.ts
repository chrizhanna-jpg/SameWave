import { getAuth } from "@clerk/express";
import type { NextFunction, Request, Response } from "express";
import { eq } from "drizzle-orm";
import { db, usersTable } from "@workspace/db";
import { recordAppOpenBestEffort } from "../lib/recordAppOpen";

const SKIP_PREFIXES = ["/admin", "/moderation", "/health"];

/**
 * After Clerk auth, record at most one app open per user per cooldown window
 * on authenticated mobile API traffic (sync, profile, uploads, etc.).
 */
export function appOpenTrackingMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  if (req.method === "OPTIONS") {
    next();
    return;
  }
  const path = req.path ?? "";
  if (SKIP_PREFIXES.some((prefix) => path.startsWith(prefix))) {
    next();
    return;
  }
  if (!process.env.CLERK_SECRET_KEY?.trim()) {
    next();
    return;
  }

  res.on("finish", () => {
    if (res.statusCode === 401 || res.statusCode === 403) return;
    let authId: string | null | undefined;
    try {
      authId = getAuth(req)?.userId;
    } catch {
      return;
    }
    if (!authId) return;

    void (async () => {
      try {
        const rows = await db
          .select({ id: usersTable.id })
          .from(usersTable)
          .where(eq(usersTable.authId, authId))
          .limit(1);
        const userId = rows[0]?.id;
        if (userId) recordAppOpenBestEffort(userId);
      } catch {
        /* best-effort */
      }
    })();
  });

  next();
}