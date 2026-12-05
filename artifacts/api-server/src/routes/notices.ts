import { Router, type IRouter } from "express";
import { resolveUserFromRequest } from "../lib/users";
import {
  ackRippleRemovedNotices,
  peekRippleRemovedNotice,
} from "../lib/rippleRemovedNotices";

const router: IRouter = Router();

// ---- GET /api/notices/ripple-removed --------------------------------------
router.get("/notices/ripple-removed", async (req, res) => {
  try {
    const user = await resolveUserFromRequest(req);
    if (!user) {
      res.status(401).json({ error: "authentication required" });
      return;
    }
    const body = await peekRippleRemovedNotice(user.id);
    res.set("Cache-Control", "private, no-store");
    res.json(body);
  } catch (err) {
    req.log.error({ err }, "ripple-removed notice peek failed");
    res.status(500).json({ error: "notice failed" });
  }
});

// ---- POST /api/notices/ripple-removed/ack ---------------------------------
router.post("/notices/ripple-removed/ack", async (req, res) => {
  try {
    const user = await resolveUserFromRequest(req);
    if (!user) {
      res.status(401).json({ error: "authentication required" });
      return;
    }
    await ackRippleRemovedNotices(user.id);
    res.set("Cache-Control", "private, no-store");
    res.json({ ok: true });
  } catch (err) {
    req.log.error({ err }, "ripple-removed notice ack failed");
    res.status(500).json({ error: "notice ack failed" });
  }
});

export default router;