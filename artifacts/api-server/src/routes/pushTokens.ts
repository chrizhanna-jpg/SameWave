import { Router, type IRouter } from "express";
import { and, eq, sql } from "drizzle-orm";
import { db, pushTokensTable } from "@workspace/db";
import { resolveUserFromRequest } from "../lib/users";
import { pushTokenRateLimiter } from "../middlewares/rateLimit";

const router: IRouter = Router();

// Expo push tokens look like: ExponentPushToken[xxxxxxxxxxxxx] (legacy
// "Expo" prefix is also valid). We accept anything in that shape and
// reject everything else outright so we don't fill the table with junk.
const EXPO_TOKEN_RE = /^Expo(?:nent)?PushToken\[[^\]]+\]$/;

// ---- POST /api/push-tokens ------------------------------------------------
// Body: { token: string; platform?: "ios" | "android" | "web" }
// Idempotent. The mobile app calls this on every cold start once the
// user has granted notification permission, so the same token from the
// same device just refreshes `updatedAt` (and rebinds to the new userId
// if the device's identity changed).
router.post("/push-tokens", pushTokenRateLimiter, async (req, res) => {
  try {
    const user = await resolveUserFromRequest(req);
    if (!user) {
      res.status(401).json({ error: "authentication required" });
      return;
    }
    const body = (req.body ?? {}) as { token?: unknown; platform?: unknown };
    const token = typeof body.token === "string" ? body.token.trim() : "";
    if (!EXPO_TOKEN_RE.test(token)) {
      res.status(400).json({ error: "invalid Expo push token" });
      return;
    }
    const platformRaw = typeof body.platform === "string" ? body.platform : "";
    const platform =
      platformRaw === "ios" || platformRaw === "android" || platformRaw === "web"
        ? platformRaw
        : "unknown";

    const prior = await db
      .select({ userId: pushTokensTable.userId })
      .from(pushTokensTable)
      .where(eq(pushTokensTable.expoToken, token))
      .limit(1);

    await db
      .insert(pushTokensTable)
      .values({
        userId: user.id,
        expoToken: token,
        platform,
      })
      .onConflictDoUpdate({
        target: pushTokensTable.expoToken,
        set: {
          userId: user.id,
          platform,
          updatedAt: sql`now()`,
        },
      });

    const previousUserId = prior[0]?.userId;
    if (previousUserId && previousUserId !== user.id) {
      req.log.warn(
        { previousUserId, userId: user.id },
        "Expo push token rebound to a signed-in account",
      );
    }

    res.json({ ok: true });
  } catch (err) {
    req.log.error({ err }, "push token register failed");
    res.status(500).json({ error: "register failed" });
  }
});

// ---- DELETE /api/push-tokens ----------------------------------------------
// Body: { token: string }
// Removes this device token so the server stops pushing to it. Idempotent:
// unknown tokens still return ok (the phone is already unsubscribed).
router.delete("/push-tokens", async (req, res) => {
  try {
    const user = await resolveUserFromRequest(req);
    if (!user) {
      res.status(401).json({ error: "authentication required" });
      return;
    }
    const body = (req.body ?? {}) as { token?: unknown };
    const token = typeof body.token === "string" ? body.token.trim() : "";
    if (!EXPO_TOKEN_RE.test(token)) {
      res.status(400).json({ error: "invalid Expo push token" });
      return;
    }

    await db
      .delete(pushTokensTable)
      .where(and(eq(pushTokensTable.expoToken, token), eq(pushTokensTable.userId, user.id)));

    res.json({ ok: true });
  } catch (err) {
    req.log.error({ err }, "push token unregister failed");
    res.status(500).json({ error: "unregister failed" });
  }
});

export default router;
