import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  DEFAULT_INVITE_URL,
  INVITE_FRIEND_BUTTON,
  INVITE_FRIEND_LINE,
  INVITE_FRIEND_POST_CEREMONY_DELAY_MS,
  INVITE_FRIEND_SKIP,
  inviteShareMessage,
  inviteUrlFromAppConfig,
  parseInviteUrl,
  shouldDeferInviteFriendToHome,
  shouldShowInviteFriendOnHome,
  shouldShowInviteFriendPrompt,
} from "../core/inviteFriend";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");

test("invite prompt shows once when ceremony done, link present, never prompted", () => {
  assert.equal(
    shouldShowInviteFriendPrompt({
      ceremonyDone: true,
      inviteUrl: DEFAULT_INVITE_URL,
      alreadyPrompted: false,
    }),
    true,
  );
  assert.equal(
    shouldShowInviteFriendPrompt({
      ceremonyDone: false,
      inviteUrl: DEFAULT_INVITE_URL,
      alreadyPrompted: false,
    }),
    false,
  );
  assert.equal(
    shouldShowInviteFriendPrompt({
      ceremonyDone: true,
      inviteUrl: null,
      alreadyPrompted: false,
    }),
    false,
  );
  assert.equal(
    shouldShowInviteFriendPrompt({
      ceremonyDone: true,
      inviteUrl: "",
      alreadyPrompted: false,
    }),
    false,
  );
  assert.equal(
    shouldShowInviteFriendPrompt({
      ceremonyDone: true,
      inviteUrl: DEFAULT_INVITE_URL,
      alreadyPrompted: true,
    }),
    false,
  );
});

test("invite waits ~3s after ceremony; leave Wave defers to Home once", () => {
  assert.equal(INVITE_FRIEND_POST_CEREMONY_DELAY_MS, 3000);
  assert.equal(
    shouldDeferInviteFriendToHome({
      delayArmed: true,
      alreadyShown: false,
      alreadyPrompted: false,
    }),
    true,
  );
  assert.equal(
    shouldDeferInviteFriendToHome({
      delayArmed: true,
      alreadyShown: true,
      alreadyPrompted: false,
    }),
    false,
  );
  assert.equal(
    shouldDeferInviteFriendToHome({
      delayArmed: false,
      alreadyShown: false,
      alreadyPrompted: false,
    }),
    false,
  );
  assert.equal(
    shouldShowInviteFriendOnHome({
      pendingFromWave: true,
      inviteUrl: DEFAULT_INVITE_URL,
      alreadyPrompted: false,
    }),
    true,
  );
  assert.equal(
    shouldShowInviteFriendOnHome({
      pendingFromWave: true,
      inviteUrl: DEFAULT_INVITE_URL,
      alreadyPrompted: true,
    }),
    false,
  );
  assert.equal(
    shouldShowInviteFriendOnHome({
      pendingFromWave: false,
      inviteUrl: DEFAULT_INVITE_URL,
      alreadyPrompted: false,
    }),
    false,
  );

  const wave = readFileSync(path.join(root, "app/wave/[id].tsx"), "utf8");
  assert.match(wave, /INVITE_FRIEND_POST_CEREMONY_DELAY_MS/);
  assert.match(wave, /markInviteFriendPendingHome/);
  assert.match(wave, /shouldDeferInviteFriendToHome/);

  const home = readFileSync(path.join(root, "app/(tabs)/home.tsx"), "utf8");
  assert.match(home, /shouldShowInviteFriendOnHome/);
  assert.match(home, /readInviteFriendPendingHome/);
  assert.match(home, /InviteFriendPrompt/);

  const prefs = readFileSync(path.join(root, "device/inviteFriendPrefs.ts"), "utf8");
  assert.match(prefs, /inviteFriendPendingHome/);
  assert.match(prefs, /markInviteFriendPendingHome/);
});

test("parseInviteUrl accepts https links only", () => {
  assert.equal(parseInviteUrl(DEFAULT_INVITE_URL), DEFAULT_INVITE_URL);
  assert.equal(parseInviteUrl("  https://samewave.app/invite  "), "https://samewave.app/invite");
  assert.equal(parseInviteUrl(""), null);
  assert.equal(parseInviteUrl("not-a-url"), null);
  assert.equal(parseInviteUrl(null), null);
});

test("inviteUrlFromAppConfig defaults when field missing; null hides prompt", () => {
  assert.equal(inviteUrlFromAppConfig({}), DEFAULT_INVITE_URL);
  assert.equal(inviteUrlFromAppConfig({ features: {} }), DEFAULT_INVITE_URL);
  assert.equal(inviteUrlFromAppConfig({ inviteUrl: null }), null);
  assert.equal(inviteUrlFromAppConfig({ inviteUrl: "" }), null);
  assert.equal(
    inviteUrlFromAppConfig({ inviteUrl: "https://samewave.app/i" }),
    "https://samewave.app/i",
  );
});

test("invite share message embeds the link", () => {
  const msg = inviteShareMessage(DEFAULT_INVITE_URL);
  assert.match(msg, /SameWave/);
  assert.ok(msg.includes(DEFAULT_INVITE_URL));
});

test("Wave screen hosts invite prompt after ceremony; never returns to Match", () => {
  const wave = readFileSync(path.join(root, "app/wave/[id].tsx"), "utf8");
  assert.match(wave, /InviteFriendPrompt/);
  assert.match(wave, /shouldShowInviteFriendPrompt/);
  assert.match(wave, /markInviteFriendPrompted/);
  assert.match(wave, /fetchInviteUrl/);
  assert.match(wave, /phase !== "done"/);
  assert.match(wave, /INVITE_FRIEND_POST_CEREMONY_DELAY_MS/);
  // #68: close still goes to Waves / origin — not Match.
  assert.match(wave, /closeToOrigin|\/\(tabs\)\/waves/);
  assert.doesNotMatch(wave, /router\.(push|replace)\(["']\/match/);
});

test("InviteFriendPrompt uses Share + Skip copy", () => {
  const prompt = readFileSync(path.join(root, "components/InviteFriendPrompt.tsx"), "utf8");
  assert.match(prompt, /Share\.share/);
  assert.match(prompt, /INVITE_FRIEND_LINE/);
  assert.match(prompt, /INVITE_FRIEND_BUTTON/);
  assert.match(prompt, /INVITE_FRIEND_SKIP/);
  assert.equal(INVITE_FRIEND_LINE.includes("Invite a friend"), true);
  assert.equal(INVITE_FRIEND_BUTTON, "Invite a friend");
  assert.equal(INVITE_FRIEND_SKIP, "Skip");
});

test("app-config exposes inviteUrl with Play Store default", () => {
  const app = readFileSync(path.join(root, "../api-server/src/app.ts"), "utf8");
  assert.match(app, /inviteUrl/);
  assert.match(app, /INVITE_URL/);
  assert.match(app, /echo\.samewaveripple\.app/);
});
