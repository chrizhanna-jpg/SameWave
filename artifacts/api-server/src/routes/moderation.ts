import { Router, type IRouter } from "express";
import { isKnownTopicId } from "../data/topicCatalog";
import { rejectIfNotModerator } from "../lib/moderator";
import {
  moderatorUsernameFromRequest,
  recordModerationAudit,
} from "../lib/moderationAuth";
import { broadcastAndroidPush } from "../lib/push";
import { resolveActiveTopicForPush } from "../lib/topicPushActive";
import {
  defaultTopicPushCopy,
  validateTopicPushPayload,
} from "../lib/topicPushCopy";
import { fetchAndroidPushReach } from "../lib/topicPushReach";
import {
  listRecentTopicPushSends,
  recordTopicPushSend,
} from "../lib/topicPushRecent";
import { peekActiveExtraTopicIds } from "../lib/presetCatalogActive";

const router: IRouter = Router();

function isAllowedTopicId(topicId: string): boolean {
  return isKnownTopicId(topicId) || peekActiveExtraTopicIds().has(topicId);
}

// ---- GET /api/moderation/push/topic-status -------------------------------
router.get("/moderation/push/topic-status", async (req, res) => {
  if (await rejectIfNotModerator(req, res)) return;
  try {
    const [activeTopic, reach] = await Promise.all([
      resolveActiveTopicForPush(),
      fetchAndroidPushReach(),
    ]);
    const copy = defaultTopicPushCopy(activeTopic.label);
    res.set("Cache-Control", "private, no-store");
    res.json({
      activeTopic,
      androidTokens: reach.tokens.length,
      androidUsers: reach.userCount,
      recentSends: listRecentTopicPushSends(),
      suggestedTitle: copy.title,
      suggestedBody: copy.body,
    });
  } catch (err) {
    req.log.error({ err }, "moderation push topic-status failed");
    res.status(500).json({ error: "topic push status failed" });
  }
});

// ---- POST /api/moderation/push/topic -------------------------------------
router.post("/moderation/push/topic", async (req, res) => {
  if (await rejectIfNotModerator(req, res)) return;

  const validated = validateTopicPushPayload(req.body);
  if (!validated.ok) {
    res.status(validated.status).json({ error: validated.error });
    return;
  }
  const { title, body } = validated;

  const rawTopicId =
    typeof (req.body as { topicId?: unknown })?.topicId === "string"
      ? (req.body as { topicId: string }).topicId.trim()
      : "";

  try {
    const activeTopic = await resolveActiveTopicForPush();
    const topicId =
      rawTopicId && isAllowedTopicId(rawTopicId)
        ? rawTopicId
        : activeTopic.id;

    const reach = await fetchAndroidPushReach();

    await broadcastAndroidPush(reach.tokens, {
      title,
      body,
      data: { kind: "daily_topic", topicId },
    });

    const sentAt = new Date().toISOString();
    recordTopicPushSend({
      sentAt,
      title,
      body,
      topicLabel: activeTopic.label,
      tokenCount: reach.tokens.length,
      userCount: reach.userCount,
    });

    const who = moderatorUsernameFromRequest(req) || "moderator";
    recordModerationAudit({
      username: who,
      action: "topic-push-send",
      detail: topicId,
      label: `${title} → ${reach.tokens.length} devices`,
    });

    res.set("Cache-Control", "private, no-store");
    res.json({
      ok: true,
      tokenCount: reach.tokens.length,
      userCount: reach.userCount,
      sentAt,
      title,
      body,
    });
  } catch (err) {
    req.log.error({ err }, "moderation push topic send failed");
    res.status(500).json({ error: "topic push send failed" });
  }
});

export default router;