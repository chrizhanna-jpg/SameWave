/**
 * Web moderation screen — individual moderator login required.
 *
 * URL: https://samewave.onrender.com/moderation
 * Auth: username + password from MODERATOR_ACCOUNTS (httpOnly session cookie).
 * Shared admin-token links are not an access model for this page.
 */
import type { Request, Response } from "express";
import { Router, type IRouter } from "express";
import {
  clearModeratorSessionCookie,
  createModeratorSessionToken,
  listModerationAudit,
  moderationAuthConfigured,
  readModeratorSession,
  recordModerationAudit,
  setModeratorSessionCookie,
  verifyModeratorPassword,
} from "../lib/moderationAuth";
import { moderationLoginRateLimiter } from "../middlewares/rateLimit";

const router: IRouter = Router();

const PAGE = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="robots" content="noindex, nofollow" />
  <title>SameWave moderation</title>
  <style>
    :root {
      --ink: #14201a; --muted: #5a6b62; --line: #d5ddd7; --soft: #eef3ef;
      --ok: #1f6b45; --warn: #8a4b12; --danger: #8b1e1e; --accent: #1d4f8c;
      --bg1: #d8ebe3; --bg2: #c5d9ef;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0; min-height: 100vh;
      font-family: "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif;
      color: var(--ink);
      background:
        radial-gradient(1200px 600px at 10% -10%, var(--bg2), transparent 60%),
        radial-gradient(900px 500px at 100% 0%, var(--bg1), transparent 55%),
        linear-gradient(180deg, #f4f7f5 0%, #e7eee9 100%);
    }
    header { padding: 28px 20px 12px; max-width: 1100px; margin: 0 auto; }
    h1 { margin: 0; font-size: clamp(28px, 4vw, 40px); letter-spacing: -0.03em; }
    .sub { margin: 8px 0 0; color: var(--muted); font-family: ui-sans-serif, system-ui, sans-serif; font-size: 14px; }
    main { max-width: 1100px; margin: 0 auto; padding: 12px 20px 64px; display: grid; gap: 16px; }
    .gate, .panel { background: #ffffffcc; backdrop-filter: blur(10px); border: 1px solid var(--line); border-radius: 18px; padding: 18px; }
    .gate { max-width: 420px; }
    label { display: block; font-family: ui-sans-serif, system-ui, sans-serif; font-size: 12px; letter-spacing: 0.04em; text-transform: uppercase; color: var(--muted); margin-bottom: 8px; }
    input { width: 100%; border: 1px solid var(--line); border-radius: 12px; padding: 12px 14px; font-size: 16px; background: #fff; color: var(--ink); margin-bottom: 12px; }
    .row { display: flex; gap: 10px; flex-wrap: wrap; align-items: center; margin-top: 8px; }
    button { appearance: none; border: 0; border-radius: 999px; padding: 10px 16px; font: 600 14px ui-sans-serif, system-ui, sans-serif; cursor: pointer; background: var(--accent); color: #fff; }
    button.soft { background: var(--soft); color: var(--ink); }
    button.danger { background: #f3e0e0; color: var(--danger); }
    button:disabled { opacity: 0.5; cursor: not-allowed; }
    .status { font-family: ui-sans-serif, system-ui, sans-serif; font-size: 13px; color: var(--muted); }
    .status.err { color: var(--danger); } .status.ok { color: var(--ok); }
    .grid { display: grid; grid-template-columns: 1.1fr 0.9fr; gap: 16px; }
    @media (max-width: 900px) { .grid { grid-template-columns: 1fr; } }
    h2 { margin: 0 0 12px; font-size: 22px; letter-spacing: -0.02em; }
    .meta { display: flex; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-bottom: 12px; font-family: ui-sans-serif, system-ui, sans-serif; font-size: 12px; color: var(--muted); }
    table { width: 100%; border-collapse: collapse; font-family: ui-sans-serif, system-ui, sans-serif; font-size: 13px; }
    th, td { text-align: left; padding: 10px 8px; border-bottom: 1px solid var(--line); vertical-align: top; }
    th { color: var(--muted); font-weight: 600; font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em; }
    .pill { display: inline-block; padding: 2px 8px; border-radius: 999px; background: var(--soft); font-size: 12px; }
    .pill.suggest { background: #fff4df; color: var(--warn); }
    .pill.new { background: #1d4f8c; color: #fff; font-weight: 700; letter-spacing: 0.04em; }
    .card-list { display: grid; gap: 10px; }
    .item { border: 1px solid var(--line); border-radius: 14px; padding: 12px; background: #fff; }
    .item.newish { border-color: #1d4f8c55; box-shadow: inset 3px 0 0 #1d4f8c; }
    .item strong { font-size: 16px; }
    .item .hint { color: var(--muted); font-family: ui-sans-serif, system-ui, sans-serif; font-size: 12px; margin-top: 4px; }
    .suggestion-fields { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin: 8px 0 4px; }
    @media (max-width: 720px) { .suggestion-fields { grid-template-columns: 1fr; } }
    .suggestion-edit { width: 100%; margin: 0; border: 1px solid var(--line); border-radius: 10px; padding: 8px 10px; font-size: 15px; background: #fff; color: var(--ink); }
    .suggestion-status { flex: 1 1 100%; margin-top: 4px; }
    .hidden { display: none !important; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; }
    .panel.new-posts { border-color: #1d4f8c44; }
    .filter-row button.active { background: var(--ink); color: #fff; }
    tr.fresh td { background: #eef5ff; }
    .field { margin-bottom: 14px; }
    .field .val { font-family: ui-sans-serif, system-ui, sans-serif; font-size: 13px; color: var(--ink); margin-left: 8px; }
    input[type="range"] { width: calc(100% - 64px); vertical-align: middle; margin-bottom: 0; }
    input[type="number"].weight { width: 88px; display: inline-block; margin: 0 0 0 8px; padding: 8px 10px; }
    .toggle-row { display: flex; align-items: center; gap: 10px; font-family: ui-sans-serif, system-ui, sans-serif; font-size: 14px; }
    .toggle-row input { width: auto; margin: 0; }
    .stat-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
    @media (max-width: 700px) { .stat-grid { grid-template-columns: 1fr; } }
    .stat { background: #fff; border: 1px solid var(--line); border-radius: 12px; padding: 12px; font-family: ui-sans-serif, system-ui, sans-serif; }
    .stat .n { font-size: 22px; font-weight: 700; letter-spacing: -0.02em; }
    .stat .l { font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em; color: var(--muted); margin-top: 4px; }
    .reported-row { display: grid; grid-template-columns: 72px 1fr auto; gap: 12px; align-items: start; }
    .reported-thumb { width: 72px; height: 72px; border-radius: 10px; object-fit: cover; background: var(--soft); border: 1px solid var(--line); cursor: pointer; }
    .reported-thumb.missing { display: flex; align-items: center; justify-content: center; font-size: 11px; color: var(--muted); }
    .pill.hide { background: #fde8e4; color: var(--danger, #a33); }
    .new-post-row { display: grid; grid-template-columns: 72px 1fr; gap: 12px; align-items: start; }
    .mod-thumb-wrap { position: relative; width: 56px; }
    .mod-thumb {
      width: 56px; height: 56px; border-radius: 10px; object-fit: cover;
      background: var(--soft); border: 1px solid var(--line); display: block;
      cursor: pointer;
    }
    .mod-thumb.missing {
      display: flex; align-items: center; justify-content: center;
      font-size: 10px; color: var(--muted); text-align: center; padding: 4px;
    }
    .mod-thumb-label {
      margin-top: 4px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 10px; line-height: 1.2; word-break: break-all;
    }
    .mod-echo-tags { display: flex; flex-wrap: wrap; gap: 2px; margin-top: 4px; }
    .mod-echo-tag {
      font-family: ui-sans-serif, system-ui, sans-serif; font-size: 9px; font-weight: 600;
      line-height: 1.2; padding: 1px 4px; border-radius: 4px; letter-spacing: 0.02em;
    }
    .mod-echo-tag.ripple { background: #e8f0ff; color: #1d4f8c; }
    .mod-echo-tag.wave { background: #e6f5ec; color: #1f6b45; }
    .mod-thumb-grid { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; max-width: 520px; }
    .user-thumb-more { margin-top: 6px; }
    .mod-echo-tag-btn {
      font-family: ui-sans-serif, system-ui, sans-serif; font-size: 9px; font-weight: 600;
      line-height: 1.2; padding: 1px 4px; border-radius: 4px; letter-spacing: 0.02em;
      border: 0; cursor: pointer;
    }
    .mod-echo-tag-btn.ripple { background: #e8f0ff; color: #1d4f8c; }
    .mod-echo-tag-btn.wave { background: #e6f5ec; color: #1f6b45; }
    .mod-echo-tag-btn:hover { filter: brightness(0.95); }
    .mod-partner-modal {
      position: fixed; inset: 0; z-index: 1000;
      display: flex; align-items: center; justify-content: center;
      background: rgba(20, 32, 26, 0.45); padding: 20px;
    }
    .mod-partner-card {
      background: #fff; border: 1px solid var(--line); border-radius: 16px;
      padding: 16px; max-width: 280px; width: 100%;
      font-family: ui-sans-serif, system-ui, sans-serif;
    }
    .mod-partner-card img { width: 100%; border-radius: 12px; display: block; margin-top: 10px; cursor: pointer; }
    .mod-photo-lightbox {
      position: fixed; inset: 0; z-index: 1100;
      display: flex; align-items: center; justify-content: center;
      background: rgba(20, 32, 26, 0.88); padding: 16px;
    }
    .mod-photo-lightbox-panel {
      display: flex; flex-direction: column; align-items: center; gap: 12px;
      max-width: 100%; max-height: 100%; pointer-events: none;
    }
    .mod-photo-lightbox-panel button { pointer-events: auto; }
    .mod-photo-lightbox-panel img {
      pointer-events: auto; max-width: min(100%, calc(100vw - 32px));
      max-height: calc(100vh - 88px); width: auto; height: auto;
      object-fit: contain; border-radius: 12px; display: block;
      box-shadow: 0 12px 40px rgba(0, 0, 0, 0.35);
    }
    .mod-partner-meta { font-size: 12px; color: var(--muted); margin-top: 8px; line-height: 1.4; }
    .push-preview {
      border: 1px solid var(--line); border-radius: 14px; padding: 14px 16px;
      background: linear-gradient(180deg, #f8faf9 0%, #fff 100%);
      font-family: ui-sans-serif, system-ui, sans-serif; max-width: 360px;
    }
    .push-preview .push-app { font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em; color: var(--muted); margin-bottom: 6px; }
    .push-preview .push-title { font-size: 15px; font-weight: 700; line-height: 1.35; color: var(--ink); }
    .push-preview .push-body { font-size: 14px; line-height: 1.4; color: var(--muted); margin-top: 4px; }
    .topic-push-recent { margin-top: 14px; font-family: ui-sans-serif, system-ui, sans-serif; font-size: 13px; }
    .topic-push-recent ul { margin: 8px 0 0; padding-left: 18px; color: var(--muted); }
    .dash-menu-row { margin-bottom: 12px; }
  </style>
</head>
<body>
  <header>
    <h1>SameWave moderation</h1>
    <p class="sub">Individual moderator login required. Near-real-time activity (8s poll). Country-level only — no GPS. Every promote / leave / Keep / Remove is audited.</p>
  </header>
  <main>
    <section id="gate" class="gate">
      <label for="username">Moderator username</label>
      <input id="username" type="text" autocomplete="username" />
      <label for="password">Password</label>
      <input id="password" type="password" autocomplete="current-password" />
      <div class="row">
        <button id="login" type="button">Sign in</button>
        <span id="gateStatus" class="status"></span>
      </div>
      <p class="sub" style="margin-top:14px">Each moderator has their own account. There is no shared link or shared password.</p>
    </section>

    <section id="dash" class="hidden">
      <div class="meta">
        <span id="liveStatus" class="status">Connecting…</span>
        <div class="row">
          <span id="who" class="status"></span>
          <button id="refresh" class="soft" type="button">Refresh now</button>
          <button id="logout" class="danger" type="button">Sign out</button>
        </div>
      </div>

      <div class="dash-menu-row row">
        <button id="toggleMatchRanking" class="soft" type="button" aria-expanded="false">Match ranking</button>
      </div>
      <section id="matchRankingPanel" class="panel hidden">
        <h2>Match ranking</h2>
        <p class="sub">Live for build 57 via <span class="mono">GET /api/config/matching</span>. Changes apply within about a minute (30s client cache + short server cache). Source: <span id="matchSource" class="mono">—</span></p>
        <div class="toggle-row field">
          <input id="matchShowAll" type="checkbox" />
          <label for="matchShowAll" style="margin:0;text-transform:none;letter-spacing:0;font-size:14px;color:var(--ink)">Show all real candidates (neither feeling nor topic last)</label>
        </div>
        <div class="field">
          <label for="wEmotion">Feeling weight <span id="wEmotionVal" class="val"></span></label>
          <input id="wEmotion" type="range" min="0" max="200" step="1" />
          <input id="wEmotionNum" class="weight" type="number" min="0" max="1000" step="1" />
        </div>
        <div class="field">
          <label for="wTopic">Topic weight <span id="wTopicVal" class="val"></span></label>
          <input id="wTopic" type="range" min="0" max="200" step="1" />
          <input id="wTopicNum" class="weight" type="number" min="0" max="1000" step="1" />
        </div>
        <div class="field">
          <label for="wSameDay">Same-day topic boost <span id="wSameDayVal" class="val"></span></label>
          <input id="wSameDay" type="range" min="0" max="500" step="5" />
          <input id="wSameDayNum" class="weight" type="number" min="0" max="5000" step="1" />
        </div>
        <div class="field">
          <label for="wRelated">Related-feeling factor <span id="wRelatedVal" class="val"></span></label>
          <input id="wRelated" type="range" min="0" max="1" step="0.01" />
          <input id="wRelatedNum" class="weight" type="number" min="0" max="1" step="0.01" />
        </div>
        <div class="row">
          <button id="matchSave" type="button">Save matching</button>
          <button id="matchReset" class="soft" type="button">Reset to defaults</button>
          <span id="matchStatus" class="status"></span>
        </div>
      </section>

      <div class="grid">
        <section class="panel">
          <h2>Match photos sent</h2>
          <p class="sub" id="presentNote">Photos returned in Match candidate API responses — not confirmed views.</p>
          <div class="stat-grid" id="presentStats">
            <div class="stat"><div class="n" id="pToday">—</div><div class="l">Today · photos / requests</div></div>
            <div class="stat"><div class="n" id="pWeek">—</div><div class="l">Last 7 days · photos / requests</div></div>
            <div class="stat"><div class="n" id="pTotal">—</div><div class="l">Total · avg photos / request</div></div>
          </div>
        </section>
      </div>

      <section class="panel">
        <h2>Per user · Match + Ripples + Waves</h2>
        <p class="sub" id="byUserNote">Photos sent to each viewer via Match candidates, plus Ripples sent / received and Waves. Sorted by photos sent (all-time). No emails.</p>
        <div style="overflow:auto">
          <table>
            <thead>
              <tr>
                <th>User</th>
                <th>Photos today</th>
                <th>Photos 7d</th>
                <th>Photos all</th>
                <th>Ripples sent</th>
                <th>Ripples recv</th>
                <th>Waves</th>
              </tr>
            </thead>
            <tbody id="byUser"></tbody>
          </table>
        </div>
      </section>

      <section class="panel">
        <h2>Daily topic override</h2>
        <p class="sub">Pick any Topic as Today&apos;s topic for everyone. Stays until you clear it — then the UTC rotation returns. Public read: <span class="mono">GET /api/config/daily-topic</span>.</p>
        <div class="field">
          <label for="dailyTopicSelect">Override topic</label>
          <select id="dailyTopicSelect" style="width:100%;border:1px solid var(--line);border-radius:12px;padding:12px 14px;font-size:16px;background:#fff;color:var(--ink);margin-bottom:12px;">
            <option value="">— UTC rotation (no override) —</option>
          </select>
          <div class="hint" id="dailyTopicToday" style="font-family:ui-sans-serif,system-ui,sans-serif;font-size:13px;color:var(--ink);margin-bottom:8px;font-weight:600;">Loading…</div>
          <div class="hint" id="dailyTopicHint" style="font-family:ui-sans-serif,system-ui,sans-serif;font-size:12px;color:var(--muted);margin-bottom:10px;">Loading…</div>
          <div class="row">
            <button id="dailyTopicSave" type="button">Save override</button>
            <button id="dailyTopicClear" class="soft" type="button">Clear override</button>
            <span id="dailyTopicStatus" class="status"></span>
          </div>
        </div>
      </section>

      <section class="panel">
        <h2>Send Today&apos;s topic push</h2>
        <p class="sub">Android only — broadcasts via Expo Push with <span class="mono">daily_topic</span> payload (opens Home). Reach is live from <span class="mono">push_tokens</span>.</p>
        <div class="hint" id="topicPushReach" style="font-family:ui-sans-serif,system-ui,sans-serif;font-size:13px;color:var(--ink);margin-bottom:12px;font-weight:600;">Loading reach…</div>
        <div class="hint" id="topicPushActive" style="font-family:ui-sans-serif,system-ui,sans-serif;font-size:12px;color:var(--muted);margin-bottom:12px;">Loading topic…</div>
        <div class="field">
          <label for="topicPushTitle">Notification title</label>
          <input id="topicPushTitle" type="text" maxlength="80" autocomplete="off" style="margin-bottom:10px;" />
          <label for="topicPushBody">Notification body</label>
          <input id="topicPushBody" type="text" maxlength="200" autocomplete="off" style="margin-bottom:10px;" />
          <div class="row">
            <button id="topicPushRefresh" class="soft" type="button">Refresh from Today&apos;s topic</button>
          </div>
        </div>
        <div class="field">
          <label>Preview</label>
          <div class="push-preview" aria-live="polite">
            <div class="push-app">SameWave</div>
            <div class="push-title" id="topicPushPreviewTitle">—</div>
            <div class="push-body" id="topicPushPreviewBody">—</div>
          </div>
        </div>
        <div class="row">
          <button id="topicPushSend" type="button">Send push to Android</button>
          <span id="topicPushStatus" class="status"></span>
        </div>
        <div class="topic-push-recent" id="topicPushRecentWrap">
          <strong>Recent sends (this server uptime)</strong>
          <ul id="topicPushRecent"></ul>
        </div>
      </section>

      <section class="panel">
        <h2>Android update banner</h2>
        <p class="sub">Set the latest Play Store <span class="mono">versionCode</span>. Closed-test builds below that show a slim in-app banner. Clear to fall back to env / <span class="mono">android-latest.json</span>. Public: <span class="mono">GET /api/public/app-config</span> → <span class="mono">android.latestVersionCode</span>.</p>
        <div class="field">
          <label for="androidLatestCode">latestVersionCode</label>
          <input id="androidLatestCode" type="number" min="1" step="1" placeholder="e.g. 58" style="width:100%;border:1px solid var(--line);border-radius:12px;padding:12px 14px;font-size:16px;background:#fff;color:var(--ink);margin-bottom:10px;" />
          <label for="androidLatestName">versionName (optional)</label>
          <input id="androidLatestName" type="text" placeholder="1.4.0" autocomplete="off" style="width:100%;border:1px solid var(--line);border-radius:12px;padding:12px 14px;font-size:16px;background:#fff;color:var(--ink);margin-bottom:10px;" />
          <label for="androidLatestMessage">Banner message (optional)</label>
          <input id="androidLatestMessage" type="text" maxlength="500" placeholder="A new version of SameWave is ready" autocomplete="off" style="width:100%;border:1px solid var(--line);border-radius:12px;padding:12px 14px;font-size:16px;background:#fff;color:var(--ink);margin-bottom:10px;" />
          <div class="hint" id="androidLatestHint" style="font-family:ui-sans-serif,system-ui,sans-serif;font-size:12px;color:var(--muted);margin-bottom:10px;">Loading…</div>
          <div class="row">
            <button id="androidLatestSave" type="button">Save latest version</button>
            <button id="androidLatestClear" class="soft" type="button">Clear override</button>
            <span id="androidLatestStatus" class="status"></span>
          </div>
        </div>
      </section>

      <section class="panel">
        <h2>Extra Topics &amp; Feelings</h2>
        <p class="sub">Add entries the app merges with built-ins. No seed — you add (e.g. Newborn, Delighted). Built-in ids cannot be overwritten. Public: <span class="mono">GET /api/config/catalog</span>.</p>
        <div class="grid">
          <div class="field">
            <h3 style="margin:0 0 8px;font:600 15px/1.3 Georgia,serif">Topic</h3>
            <label for="catTopicId">id</label>
            <input id="catTopicId" placeholder="newborn" autocomplete="off" style="width:100%;margin-bottom:8px;border:1px solid var(--line);border-radius:12px;padding:10px 12px;font-size:15px;" />
            <label for="catTopicLabel">label</label>
            <input id="catTopicLabel" placeholder="Newborn" autocomplete="off" style="width:100%;margin-bottom:8px;border:1px solid var(--line);border-radius:12px;padding:10px 12px;font-size:15px;" />
            <label for="catTopicDesc">description</label>
            <input id="catTopicDesc" placeholder="First days with a newborn" autocomplete="off" style="width:100%;margin-bottom:8px;border:1px solid var(--line);border-radius:12px;padding:10px 12px;font-size:15px;" />
            <label for="catTopicAliases">aliases (comma)</label>
            <input id="catTopicAliases" placeholder="baby newborn, first days" autocomplete="off" style="width:100%;margin-bottom:8px;border:1px solid var(--line);border-radius:12px;padding:10px 12px;font-size:15px;" />
            <div class="row">
              <button id="catTopicSave" type="button">Save topic</button>
              <span id="catTopicStatus" class="status"></span>
            </div>
            <div id="catTopicList" class="card-list" style="margin-top:12px"></div>
          </div>
          <div class="field">
            <h3 style="margin:0 0 8px;font:600 15px/1.3 Georgia,serif">Feeling</h3>
            <label for="catEmotionId">id</label>
            <input id="catEmotionId" placeholder="delighted" autocomplete="off" style="width:100%;margin-bottom:8px;border:1px solid var(--line);border-radius:12px;padding:10px 12px;font-size:15px;" />
            <label for="catEmotionLabel">label</label>
            <input id="catEmotionLabel" placeholder="Delighted" autocomplete="off" style="width:100%;margin-bottom:8px;border:1px solid var(--line);border-radius:12px;padding:10px 12px;font-size:15px;" />
            <label for="catEmotionDesc">description</label>
            <input id="catEmotionDesc" placeholder="Quietly delighted" autocomplete="off" style="width:100%;margin-bottom:8px;border:1px solid var(--line);border-radius:12px;padding:10px 12px;font-size:15px;" />
            <label for="catEmotionAliases">aliases (comma)</label>
            <input id="catEmotionAliases" placeholder="delight, pleased" autocomplete="off" style="width:100%;margin-bottom:8px;border:1px solid var(--line);border-radius:12px;padding:10px 12px;font-size:15px;" />
            <label for="catEmotionRelated">related ids (comma)</label>
            <input id="catEmotionRelated" placeholder="joy, overjoyed, gratitude" autocomplete="off" style="width:100%;margin-bottom:8px;border:1px solid var(--line);border-radius:12px;padding:10px 12px;font-size:15px;" />
            <div class="row">
              <button id="catEmotionSave" type="button">Save feeling</button>
              <span id="catEmotionStatus" class="status"></span>
            </div>
            <div id="catEmotionList" class="card-list" style="margin-top:12px"></div>
          </div>
        </div>
      </section>

      <section class="panel" id="reportedPanel">
        <div class="meta" style="margin-bottom:8px">
          <h2 style="margin:0">Reported photos</h2>
        </div>
        <p class="sub" id="reportedMeta">Photos with at least one report. Keep restores to the pool; Remove takes down permanently. Auto-hidden at 3 reports.</p>
        <div id="reportedPhotos" class="card-list"></div>
      </section>

      <section class="panel" id="removedPanel">
        <div class="meta" style="margin-bottom:8px">
          <h2 style="margin:0">Removed photos</h2>
        </div>
        <p class="sub" id="removedMeta">Moderator take-downs and owner removals. Restore returns a moderator-removed photo to the pool.</p>
        <div id="removedPhotos" class="card-list"></div>
      </section>

      <section class="panel new-posts">
        <div class="meta" style="margin-bottom:8px">
          <h2 style="margin:0">New posts</h2>
          <div class="row filter-row">
            <button type="button" class="soft active" data-filter="new" id="filterNew">New (30m)</button>
            <button type="button" class="soft" data-filter="hour" id="filterHour">Last hour</button>
            <button type="button" class="soft" data-filter="all" id="filterAll">All recent</button>
          </div>
        </div>
        <p class="sub" id="newPostsMeta">Fresh uploads appear here first — recent-first with a clear New cue.</p>
        <div id="newPosts" class="card-list"></div>
      </section>

      <div class="grid">
        <section class="panel">
          <h2>Topic suggestions</h2>
          <p class="sub" id="suggestMeta">Something else free-text waiting for promote / leave.</p>
          <div id="suggestions" class="card-list"></div>
          <h2 style="margin-top:22px">Audit log</h2>
          <div style="overflow:auto">
            <table>
              <thead><tr><th>When</th><th>Who</th><th>Action</th><th>Topic</th></tr></thead>
              <tbody id="audit"></tbody>
            </table>
          </div>
        </section>
        <section class="panel">
          <h2>Active users</h2>
          <p class="sub" id="activeUsersMeta">Sign-ins, app opens, and uploads in the last 7 days.</p>
          <div style="overflow:auto">
            <table>
              <thead><tr><th>User</th><th>Home</th><th>Signed in</th><th>Opens (7d)</th><th>Uploads (7d)</th><th>Last activity</th></tr></thead>
              <tbody id="users"></tbody>
            </table>
          </div>
        </section>
      </div>
    </section>
    <div id="echoPartnerModal" class="mod-partner-modal hidden" role="dialog" aria-modal="true" aria-label="Echo partner">
      <div class="mod-partner-card">
        <strong id="echoPartnerTitle">Partner</strong>
        <div id="echoPartnerMeta" class="mod-partner-meta"></div>
        <div id="echoPartnerThumb"></div>
        <div class="row" style="margin-top:12px">
          <button type="button" class="soft" id="echoPartnerClose">Close</button>
        </div>
      </div>
    </div>
    <div id="modPhotoLightbox" class="mod-photo-lightbox hidden" role="dialog" aria-modal="true" aria-label="Photo preview">
      <div class="mod-photo-lightbox-panel">
        <img id="modPhotoLightboxImg" alt="" />
        <button type="button" class="soft" id="modPhotoLightboxClose">Close</button>
      </div>
    </div>
  </main>
  <script>
    const gate = document.getElementById("gate");
    const dash = document.getElementById("dash");
    const gateStatus = document.getElementById("gateStatus");
    const liveStatus = document.getElementById("liveStatus");
    const who = document.getElementById("who");
    const suggestionsEl = document.getElementById("suggestions");
    const newPostsEl = document.getElementById("newPosts");
    const newPostsMeta = document.getElementById("newPostsMeta");
    const usersEl = document.getElementById("users");
    const activeUsersMeta = document.getElementById("activeUsersMeta");
    const byUserEl = document.getElementById("byUser");
    const auditEl = document.getElementById("audit");
    const suggestMeta = document.getElementById("suggestMeta");
    const reportedPhotosEl = document.getElementById("reportedPhotos");
    const reportedMeta = document.getElementById("reportedMeta");
    const removedPhotosEl = document.getElementById("removedPhotos");
    const removedMeta = document.getElementById("removedMeta");
    let timer = null;
    let busy = false;
    let me = null;
    let reportedBusy = false;
    let removedBusy = false;
    let postFilter = "new";
    let latestPosts = [];
    let latestByUser = [];
    let lastUploadSummary = null;
    let lastTopicPushStatus = null;
    let photoEchoTags = {};
    let photoEchoMatches = {};
    let newPostsShown = 50;
    const userUploadsShown = {};
    const userThumbsOpen = {};
    let matchRankingOpen = false;
    let lastPresentation = null;
    const THUMB_PAGE = 50;
    let matchDefaults = { showAll: true, weights: { emotion: 70, topic: 45, sameDayTopic: 220, relatedEmotionFactor: 0.45 } };

    function esc(s) {
      return String(s ?? "").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
    }
    function bindWeight(rangeId, numId, valId) {
      const range = document.getElementById(rangeId);
      const num = document.getElementById(numId);
      const val = document.getElementById(valId);
      const sync = (from) => {
        const v = from === "num" ? num.value : range.value;
        range.value = v;
        num.value = v;
        val.textContent = String(v);
      };
      range.addEventListener("input", () => sync("range"));
      num.addEventListener("input", () => sync("num"));
      sync("range");
    }
    bindWeight("wEmotion", "wEmotionNum", "wEmotionVal");
    bindWeight("wTopic", "wTopicNum", "wTopicVal");
    bindWeight("wSameDay", "wSameDayNum", "wSameDayVal");
    bindWeight("wRelated", "wRelatedNum", "wRelatedVal");

    function fillMatching(cfg) {
      if (!cfg) return;
      document.getElementById("matchShowAll").checked = !!cfg.showAll;
      const w = cfg.weights || {};
      const setPair = (rangeId, numId, valId, v) => {
        const range = document.getElementById(rangeId);
        const num = document.getElementById(numId);
        const val = document.getElementById(valId);
        range.value = v;
        num.value = v;
        val.textContent = String(v);
      };
      setPair("wEmotion", "wEmotionNum", "wEmotionVal", w.emotion ?? 70);
      setPair("wTopic", "wTopicNum", "wTopicVal", w.topic ?? 45);
      setPair("wSameDay", "wSameDayNum", "wSameDayVal", w.sameDayTopic ?? 220);
      setPair("wRelated", "wRelatedNum", "wRelatedVal", w.relatedEmotionFactor ?? 0.45);
      document.getElementById("matchSource").textContent = (cfg.source || "—") + (cfg.updatedAt ? (" · " + when(cfg.updatedAt)) : "");
    }

    function readMatchingForm() {
      return {
        showAll: document.getElementById("matchShowAll").checked,
        weights: {
          emotion: Number(document.getElementById("wEmotionNum").value),
          topic: Number(document.getElementById("wTopicNum").value),
          sameDayTopic: Number(document.getElementById("wSameDayNum").value),
          relatedEmotionFactor: Number(document.getElementById("wRelatedNum").value),
        },
      };
    }

    function modThumbUrl(photoId) {
      return "/api/admin/photos/" + encodeURIComponent(photoId) + "/thumb";
    }

    function renderEchoTags(photoId) {
      const matches = photoEchoMatches[photoId] || [];
      if (matches.length) {
        const parts = matches.map((m) => {
          const base = m.kind === "wave" ? "Wave" : "Ripple";
          const label = m.partnerUserLabel ? base + " · " + m.partnerUserLabel : base;
          const payload = encodeURIComponent(JSON.stringify(m));
          return '<button type="button" class="mod-echo-tag-btn ' + m.kind + '" data-echo-partner="' + esc(payload) + '" title="' + esc(m.partnerUserLabel) + '">' + label + "</button>";
        });
        return '<div class="mod-echo-tags">' + parts.join("") + "</div>";
      }
      const t = photoEchoTags[photoId] || {};
      const parts = [];
      if (t.inRipple) parts.push('<span class="mod-echo-tag ripple">Ripple</span>');
      if (t.inWave) parts.push('<span class="mod-echo-tag wave">Wave</span>');
      return parts.length ? '<div class="mod-echo-tags">' + parts.join("") + "</div>" : "";
    }

    function bindEchoPartnerButtons(root) {
      (root || document).querySelectorAll("[data-echo-partner]").forEach((btn) => {
        if (btn.dataset.boundEcho) return;
        btn.dataset.boundEcho = "1";
        btn.addEventListener("click", () => {
          let m;
          try {
            const raw = btn.getAttribute("data-echo-partner") || "";
            m = JSON.parse(decodeURIComponent(raw));
          } catch { return; }
          openEchoPartnerModal(m);
        });
      });
    }

    function openEchoPartnerModal(m) {
      const modal = document.getElementById("echoPartnerModal");
      const title = document.getElementById("echoPartnerTitle");
      const meta = document.getElementById("echoPartnerMeta");
      const thumb = document.getElementById("echoPartnerThumb");
      if (!modal || !title || !meta || !thumb || !m) return;
      const kind = m.kind === "wave" ? "Wave" : "Ripple";
      title.textContent = kind + " · partner";
      meta.innerHTML = '<span class="mono">' + esc(m.partnerUserLabel || m.partnerUserId || "—") + "</span>"
        + (m.at ? ("<br>" + esc(when(m.at))) : "");
      thumb.innerHTML = '<img alt="" src="' + modThumbUrl(m.partnerPhotoId) + '" />';
      modal.classList.remove("hidden");
    }

    function closeEchoPartnerModal() {
      const modal = document.getElementById("echoPartnerModal");
      if (modal) modal.classList.add("hidden");
    }

    function openModPhotoLightbox(src) {
      const modal = document.getElementById("modPhotoLightbox");
      const img = document.getElementById("modPhotoLightboxImg");
      if (!modal || !img || !src) return;
      img.src = src;
      modal.classList.remove("hidden");
    }

    function closeModPhotoLightbox() {
      const modal = document.getElementById("modPhotoLightbox");
      const img = document.getElementById("modPhotoLightboxImg");
      if (modal) modal.classList.add("hidden");
      if (img) img.removeAttribute("src");
    }

    function onDashboardThumbClick(e) {
      const t = e.target;
      if (!t || t.tagName !== "IMG") return;
      if (t.classList.contains("mod-thumb") || t.classList.contains("reported-thumb")) {
        openModPhotoLightbox(t.getAttribute("src") || t.src);
        return;
      }
      if (t.closest && t.closest("#echoPartnerThumb")) {
        openModPhotoLightbox(t.getAttribute("src") || t.src);
      }
    }

    function renderModThumb(photoId, thumbAvailable, labelHtml) {
      const thumb = thumbAvailable
        ? '<img class="mod-thumb" loading="lazy" alt="" src="' + modThumbUrl(photoId) + '" />'
        : '<div class="mod-thumb missing">No thumb</div>';
      return '<div class="mod-thumb-wrap">' + thumb + (labelHtml || "") + renderEchoTags(photoId) + "</div>";
    }

    function collectDashboardPhotoIds() {
      const ids = [];
      for (const p of latestPosts || []) {
        if (p && p.photoId) ids.push(p.photoId);
      }
      for (const u of latestByUser || []) {
        for (const up of u.uploads || []) {
          if (up && up.photoId) ids.push(up.photoId);
        }
      }
      return ids;
    }

    async function loadPhotoEchoTags() {
      const ids = [...new Set(collectDashboardPhotoIds().filter(Boolean))];
      if (!ids.length) {
        photoEchoTags = {};
        photoEchoMatches = {};
        return;
      }
      const [tagsBody, matchesBody] = await Promise.all([
        api("/api/admin/photo-echo-tags", {
          method: "POST",
          body: JSON.stringify({ photoIds: ids }),
        }),
        api("/api/admin/photo-echo-matches", {
          method: "POST",
          body: JSON.stringify({ photoIds: ids }),
        }),
      ]);
      photoEchoTags = tagsBody.tags || {};
      photoEchoMatches = matchesBody.matches || {};
    }

    function renderUserUploadThumbs(userId, uploads) {
      const all = uploads || [];
      if (!all.length) return "";
      const open = !!userThumbsOpen[userId];
      const toggleBtn =
        '<button type="button" class="soft user-thumb-more" data-user-thumbs="' + esc(userId) + '">'
        + (open ? "Hide photos" : "Show photos (" + esc(all.length) + ")") + "</button>";
      if (!open) return toggleBtn;
      const shown = userUploadsShown[userId] ?? THUMB_PAGE;
      const slice = all.slice(0, shown);
      const grid = slice.map((up) => renderModThumb(up.photoId, up.thumbAvailable, "")).join("");
      const more =
        all.length > shown
          ? '<div class="row user-thumb-more"><button type="button" class="soft" data-user-more="' + esc(userId) + '">Show more (' + esc(all.length - shown) + ")</button></div>"
          : "";
      return toggleBtn + '<div class="mod-thumb-grid">' + grid + "</div>" + more;
    }

    function renderPresentation(stats) {
      if (!stats) return;
      lastPresentation = stats;
      document.getElementById("presentNote").textContent = stats.note || "Photos sent to phones — not confirmed views.";
      const t = stats.today || {};
      const w = stats.last7Days || {};
      const tot = stats.total || {};
      const avg = (stats.averagePhotosPerRequest || {}).total;
      document.getElementById("pToday").textContent = (t.photosSent ?? 0) + " / " + (t.requests ?? 0);
      document.getElementById("pWeek").textContent = (w.photosSent ?? 0) + " / " + (w.requests ?? 0);
      document.getElementById("pTotal").textContent = (tot.photosSent ?? 0) + " · avg " + (avg ?? 0);
      if (stats.byUserNote) {
        document.getElementById("byUserNote").textContent = stats.byUserNote;
      }
      const rows = stats.byUser || [];
      latestByUser = rows;
      byUserEl.innerHTML = rows.map((u) => {
        const userCell =
          '<div class="mono">' + esc(u.userLabel) + "</div>" + renderUserUploadThumbs(u.userId, u.uploads);
        return "<tr><td>" + userCell + "</td>"
        + "<td>" + esc(u.photosSentToday) + "</td>"
        + "<td>" + esc(u.photosSentLast7Days) + "</td>"
        + "<td>" + esc(u.photosSentAllTime) + "</td>"
        + "<td>" + esc(u.ripplesSentAllTime) + (u.ripplesSentLast7Days ? " <span class='pill'>" + esc(u.ripplesSentLast7Days) + " /7d</span>" : "") + "</td>"
        + "<td>" + esc(u.ripplesReceivedAllTime) + (u.ripplesReceivedLast7Days ? " <span class='pill'>" + esc(u.ripplesReceivedLast7Days) + " /7d</span>" : "") + "</td>"
        + "<td>" + esc(u.wavesAllTime) + (u.wavesLast7Days ? " <span class='pill'>" + esc(u.wavesLast7Days) + " /7d</span>" : "") + "</td></tr>";
      }).join("") || '<tr><td colspan="7">No Match deliveries recorded yet.</td></tr>';
      byUserEl.querySelectorAll("[data-user-more]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const id = btn.getAttribute("data-user-more");
          if (!id) return;
          userUploadsShown[id] = (userUploadsShown[id] ?? THUMB_PAGE) + THUMB_PAGE;
          renderPresentation(lastPresentation);
        });
      });
      byUserEl.querySelectorAll("[data-user-thumbs]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const id = btn.getAttribute("data-user-thumbs");
          if (!id) return;
          userThumbsOpen[id] = !userThumbsOpen[id];
          renderPresentation(lastPresentation);
        });
      });
      bindEchoPartnerButtons(byUserEl);
    }

    function fillDailyTopic(body) {
      const select = document.getElementById("dailyTopicSelect");
      const hint = document.getElementById("dailyTopicHint");
      const today = document.getElementById("dailyTopicToday");
      const topics = body.topics || [];
      const current = body.overrideTopicId || "";
      const prev = select.value;
      select.innerHTML = '<option value="">— No manual override —</option>' +
        topics.map((t) => '<option value="' + esc(t.id) + '">' + esc(t.label) + " (" + esc(t.id) + ")</option>").join("");
      select.value = current || prev || "";
      if (today) {
        today.textContent = body.todaySummary || "Today: —";
      }
      if (current) {
        hint.textContent = "Manual override active: " + (body.label || current) + (body.updatedAt ? (" · set " + when(body.updatedAt)) : "") + ". Automation waits until you clear.";
      } else if (body.effectiveSource === "auto") {
        hint.textContent = "No manual override — today's topic and feeling come from uploads (automation on).";
      } else if (body.automationEnabled) {
        hint.textContent = "No manual override — not enough upload data yet; clients use UTC rotation.";
      } else {
        hint.textContent = "Automation off — clients use UTC Daily rotation when override is empty.";
      }
    }

    function fillAndroidLatest(body) {
      const codeEl = document.getElementById("androidLatestCode");
      const nameEl = document.getElementById("androidLatestName");
      const msgEl = document.getElementById("androidLatestMessage");
      const hint = document.getElementById("androidLatestHint");
      if (!codeEl || !hint) return;
      const overrideCode = body && body.versionCode != null ? body.versionCode : "";
      codeEl.value = overrideCode === "" ? "" : String(overrideCode);
      nameEl.value = (body && body.versionName) || "";
      msgEl.value = (body && body.updateMessage) || "";
      const eff = body && body.effective ? body.effective : null;
      if (overrideCode === "" || overrideCode == null) {
        hint.textContent = eff
          ? ("No DB override — public app-config uses env/file → versionCode " + eff.latestVersionCode + (eff.latestVersionName ? (" (" + eff.latestVersionName + ")") : "") + ".")
          : "No DB override — env/file fallback.";
      } else {
        hint.textContent = "DB override active → versionCode " + overrideCode
          + (body.versionName ? (" (" + body.versionName + ")") : "")
          + (body.updatedAt ? (" · updated " + when(body.updatedAt)) : "") + ".";
      }
    }

    async function saveAndroidLatest() {
      const status = document.getElementById("androidLatestStatus");
      const versionCode = document.getElementById("androidLatestCode").value;
      const versionName = document.getElementById("androidLatestName").value;
      const updateMessage = document.getElementById("androidLatestMessage").value;
      status.textContent = "Saving…";
      status.className = "status";
      try {
        const body = await api("/api/admin/android-latest", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            versionCode: versionCode === "" ? null : Number(versionCode),
            versionName: versionName || null,
            updateMessage: updateMessage || null,
          }),
        });
        fillAndroidLatest(body);
        status.textContent = "Saved";
        status.className = "status ok";
      } catch (e) {
        status.textContent = (e && e.message) || "Save failed";
        status.className = "status err";
      }
    }

    async function clearAndroidLatest() {
      const status = document.getElementById("androidLatestStatus");
      status.textContent = "Clearing…";
      status.className = "status";
      try {
        const body = await api("/api/admin/android-latest", { method: "DELETE" });
        fillAndroidLatest(body);
        status.textContent = "Cleared";
        status.className = "status ok";
      } catch (e) {
        status.textContent = (e && e.message) || "Clear failed";
        status.className = "status err";
      }
    }

    async function saveDailyTopic() {
      const status = document.getElementById("dailyTopicStatus");
      const topicId = document.getElementById("dailyTopicSelect").value;
      status.textContent = "Saving…";
      status.className = "status";
      try {
        if (!topicId) {
          const body = await api("/api/admin/daily-topic", { method: "DELETE" });
          fillDailyTopic(body);
          status.textContent = "Cleared — UTC rotation.";
        } else {
          const body = await api("/api/admin/daily-topic", {
            method: "PUT",
            body: JSON.stringify({ topicId }),
          });
          fillDailyTopic(body);
          status.textContent = "Override saved.";
        }
        status.className = "status ok";
        loadTopicPushStatus().catch(() => {});
      } catch (e) {
        status.textContent = e.message || "Save failed";
        status.className = "status err";
      }
    }

    async function clearDailyTopic() {
      const status = document.getElementById("dailyTopicStatus");
      status.textContent = "Clearing…";
      status.className = "status";
      try {
        const body = await api("/api/admin/daily-topic", { method: "DELETE" });
        fillDailyTopic(body);
        document.getElementById("dailyTopicSelect").value = "";
        status.textContent = "Cleared — UTC rotation.";
        status.className = "status ok";
        if (lastTopicPushStatus) loadTopicPushStatus().catch(() => {});
      } catch (e) {
        status.textContent = e.message || "Clear failed";
        status.className = "status err";
      }
    }

    function topicPushUpdatePreview() {
      const t = document.getElementById("topicPushPreviewTitle");
      const b = document.getElementById("topicPushPreviewBody");
      const titleIn = document.getElementById("topicPushTitle");
      const bodyIn = document.getElementById("topicPushBody");
      if (t) t.textContent = (titleIn && titleIn.value.trim()) || "—";
      if (b) b.textContent = (bodyIn && bodyIn.value.trim()) || "—";
    }

    function renderTopicPushRecent(list) {
      const ul = document.getElementById("topicPushRecent");
      if (!ul) return;
      if (!list || !list.length) {
        ul.innerHTML = "<li>None yet this uptime.</li>";
        return;
      }
      ul.innerHTML = list.map((s) => "<li>" + esc(when(s.sentAt)) + " · " + esc(s.title) + " · " + esc(s.tokenCount) + " devices · " + esc(s.topicLabel) + "</li>").join("");
    }

    function fillTopicPush(body) {
      lastTopicPushStatus = body || null;
      const reach = document.getElementById("topicPushReach");
      const active = document.getElementById("topicPushActive");
      if (reach) {
        reach.textContent = String(body.androidTokens ?? 0) + " Android devices / " + String(body.androidUsers ?? 0) + " users";
      }
      if (active && body.activeTopic) {
        active.textContent = "Active Today's topic: " + body.activeTopic.label + " (" + body.activeTopic.id + ")";
      }
      renderTopicPushRecent(body.recentSends || []);
      topicPushUpdatePreview();
    }

    function applyTopicPushDraft(title, body) {
      const titleEl = document.getElementById("topicPushTitle");
      const bodyEl = document.getElementById("topicPushBody");
      if (titleEl) titleEl.value = title || "";
      if (bodyEl) bodyEl.value = body || "";
      topicPushUpdatePreview();
    }

    function refreshTopicPushDraftFromStatus() {
      if (!lastTopicPushStatus) return;
      applyTopicPushDraft(lastTopicPushStatus.suggestedTitle, lastTopicPushStatus.suggestedBody);
    }

    async function loadTopicPushStatus() {
      const body = await api("/api/moderation/push/topic-status");
      fillTopicPush(body);
      const titleEl = document.getElementById("topicPushTitle");
      if (titleEl && !titleEl.value.trim()) {
        applyTopicPushDraft(body.suggestedTitle, body.suggestedBody);
      }
      return body;
    }

    async function sendTopicPush() {
      const status = document.getElementById("topicPushStatus");
      const title = document.getElementById("topicPushTitle").value.trim();
      const bodyText = document.getElementById("topicPushBody").value.trim();
      if (!title || !bodyText) {
        status.textContent = "Title and body required.";
        status.className = "status err";
        return;
      }
      const devices = (lastTopicPushStatus && lastTopicPushStatus.androidTokens) ?? 0;
      let warn = "";
      const recent = lastTopicPushStatus && lastTopicPushStatus.recentSends && lastTopicPushStatus.recentSends[0];
      if (recent && recent.sentAt) {
        const age = Date.now() - Date.parse(recent.sentAt);
        if (Number.isFinite(age) && age < 10 * 60 * 1000) {
          warn = "\\n\\nWarning: a topic push was already sent within the last 10 minutes.";
        }
      }
      const msg = "Send this push to " + devices + " Android device(s)?\\n\\nTitle: " + title + "\\n\\nBody: " + bodyText + warn;
      if (!confirm(msg)) return;
      status.textContent = "Sending…";
      status.className = "status";
      try {
        const body = await api("/api/moderation/push/topic", {
          method: "POST",
          body: JSON.stringify({ title, body: bodyText }),
        });
        await loadTopicPushStatus();
        status.textContent = "Sent to " + body.tokenCount + " devices.";
        status.className = "status ok";
      } catch (e) {
        status.textContent = (e && e.message) || "Send failed";
        status.className = "status err";
      }
    }

    function splitCsv(raw) {
      return String(raw || "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
    }
    function dedupeAliases(list) {
      const out = [];
      const seen = new Set();
      for (const raw of list || []) {
        const t = String(raw || "").trim();
        if (!t) continue;
        const key = t.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        out.push(t);
      }
      return out;
    }

    function fillCatalog(body) {
      const topics = body.topics || [];
      const emotions = body.emotions || [];
      const topicList = document.getElementById("catTopicList");
      const emotionList = document.getElementById("catEmotionList");
      topicList.innerHTML = topics.length
        ? topics.map((t) => {
            const active = t.active !== false;
            return '<div class="card" style="padding:10px 12px;margin-bottom:8px">' +
              '<div><strong>' + esc(t.label) + '</strong> <span class="mono">' + esc(t.id) + '</span>' +
              (active ? '' : ' · <em>inactive</em>') + '</div>' +
              '<div class="row" style="margin-top:8px">' +
              '<button type="button" class="soft" data-cat-topic-edit="' + esc(t.id) + '">Edit</button>' +
              '<button type="button" class="soft" data-cat-topic-active="' + esc(t.id) + '" data-active="' + (active ? '0' : '1') + '">' +
              (active ? 'Deactivate' : 'Activate') + '</button>' +
              '</div></div>';
          }).join("")
        : '<p class="sub">No extra Topics yet.</p>';
      emotionList.innerHTML = emotions.length
        ? emotions.map((e) => {
            const active = e.active !== false;
            return '<div class="card" style="padding:10px 12px;margin-bottom:8px">' +
              '<div><strong>' + esc(e.label) + '</strong> <span class="mono">' + esc(e.id) + '</span>' +
              (active ? '' : ' · <em>inactive</em>') + '</div>' +
              '<div class="row" style="margin-top:8px">' +
              '<button type="button" class="soft" data-cat-emotion-edit="' + esc(e.id) + '">Edit</button>' +
              '<button type="button" class="soft" data-cat-emotion-active="' + esc(e.id) + '" data-active="' + (active ? '0' : '1') + '">' +
              (active ? 'Deactivate' : 'Activate') + '</button>' +
              '</div></div>';
          }).join("")
        : '<p class="sub">No extra Feelings yet.</p>';

      topicList.querySelectorAll("[data-cat-topic-edit]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const row = topics.find((t) => t.id === btn.getAttribute("data-cat-topic-edit"));
          if (!row) return;
          document.getElementById("catTopicId").value = row.id;
          document.getElementById("catTopicLabel").value = row.label || "";
          document.getElementById("catTopicDesc").value = row.description || "";
          document.getElementById("catTopicAliases").value = (row.aliases || []).join(", ");
        });
      });
      topicList.querySelectorAll("[data-cat-topic-active]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const id = btn.getAttribute("data-cat-topic-active");
          const active = btn.getAttribute("data-active") === "1";
          void setCatalogTopicActive(id, active);
        });
      });
      emotionList.querySelectorAll("[data-cat-emotion-edit]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const row = emotions.find((e) => e.id === btn.getAttribute("data-cat-emotion-edit"));
          if (!row) return;
          document.getElementById("catEmotionId").value = row.id;
          document.getElementById("catEmotionLabel").value = row.label || "";
          document.getElementById("catEmotionDesc").value = row.description || "";
          document.getElementById("catEmotionAliases").value = (row.aliases || []).join(", ");
          document.getElementById("catEmotionRelated").value = (row.related || []).join(", ");
        });
      });
      emotionList.querySelectorAll("[data-cat-emotion-active]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const id = btn.getAttribute("data-cat-emotion-active");
          const active = btn.getAttribute("data-active") === "1";
          void setCatalogEmotionActive(id, active);
        });
      });
    }

    async function saveCatalogTopic() {
      const status = document.getElementById("catTopicStatus");
      status.textContent = "Saving…";
      status.className = "status";
      try {
        const body = await api("/api/admin/catalog/topics", {
          method: "PUT",
          body: JSON.stringify({
            id: document.getElementById("catTopicId").value,
            label: document.getElementById("catTopicLabel").value,
            description: document.getElementById("catTopicDesc").value,
            aliases: splitCsv(document.getElementById("catTopicAliases").value),
            active: true,
          }),
        });
        fillCatalog(body);
        status.textContent = "Topic saved.";
        status.className = "status ok";
      } catch (e) {
        status.textContent = e.message || "Save failed";
        status.className = "status err";
      }
    }

    async function setCatalogTopicActive(id, active) {
      const status = document.getElementById("catTopicStatus");
      status.textContent = active ? "Activating…" : "Deactivating…";
      status.className = "status";
      try {
        const body = await api("/api/admin/catalog/topics/" + encodeURIComponent(id) + "/active", {
          method: "PUT",
          body: JSON.stringify({ active }),
        });
        fillCatalog(body);
        status.textContent = active ? "Activated." : "Deactivated.";
        status.className = "status ok";
      } catch (e) {
        status.textContent = e.message || "Update failed";
        status.className = "status err";
      }
    }

    async function saveCatalogEmotion() {
      const status = document.getElementById("catEmotionStatus");
      status.textContent = "Saving…";
      status.className = "status";
      try {
        const body = await api("/api/admin/catalog/emotions", {
          method: "PUT",
          body: JSON.stringify({
            id: document.getElementById("catEmotionId").value,
            label: document.getElementById("catEmotionLabel").value,
            description: document.getElementById("catEmotionDesc").value,
            aliases: splitCsv(document.getElementById("catEmotionAliases").value),
            related: splitCsv(document.getElementById("catEmotionRelated").value),
            active: true,
          }),
        });
        fillCatalog(body);
        status.textContent = "Feeling saved.";
        status.className = "status ok";
      } catch (e) {
        status.textContent = e.message || "Save failed";
        status.className = "status err";
      }
    }

    async function setCatalogEmotionActive(id, active) {
      const status = document.getElementById("catEmotionStatus");
      status.textContent = active ? "Activating…" : "Deactivating…";
      status.className = "status";
      try {
        const body = await api("/api/admin/catalog/emotions/" + encodeURIComponent(id) + "/active", {
          method: "PUT",
          body: JSON.stringify({ active }),
        });
        fillCatalog(body);
        status.textContent = active ? "Activated." : "Deactivated.";
        status.className = "status ok";
      } catch (e) {
        status.textContent = e.message || "Update failed";
        status.className = "status err";
      }
    }

    async function saveMatching() {
      const status = document.getElementById("matchStatus");
      status.textContent = "Saving…";
      status.className = "status";
      try {
        const body = await api("/api/admin/matching", {
          method: "PUT",
          body: JSON.stringify(readMatchingForm()),
        });
        fillMatching(body);
        status.textContent = "Saved.";
        status.className = "status ok";
      } catch (e) {
        status.textContent = e.message || "Save failed";
        status.className = "status err";
      }
    }

    async function resetMatching() {
      const status = document.getElementById("matchStatus");
      status.textContent = "Resetting…";
      status.className = "status";
      try {
        const body = await api("/api/admin/matching/reset", { method: "POST", body: "{}" });
        fillMatching(body);
        status.textContent = "Reset to " + (body.source || "defaults") + ".";
        status.className = "status ok";
      } catch (e) {
        status.textContent = e.message || "Reset failed";
        status.className = "status err";
      }
    }
    function when(iso) {
      if (!iso) return "—";
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return esc(iso);
      return d.toLocaleString(undefined, { hour: "2-digit", minute: "2-digit", day: "numeric", month: "short" });
    }
    function country(code) { return code ? esc(String(code).toUpperCase()) : "—"; }

    async function api(path, options = {}) {
      const res = await fetch(path, {
        credentials: "same-origin",
        ...options,
        headers: { Accept: "application/json", "Content-Type": "application/json", ...(options.headers || {}) },
      });
      let body = {};
      try { body = await res.json(); } catch {}
      if (!res.ok) {
        const err = new Error(body.error || ("HTTP " + res.status));
        err.status = res.status;
        throw err;
      }
      return body;
    }

    async function login() {
      const username = document.getElementById("username").value.trim();
      const password = document.getElementById("password").value;
      gateStatus.textContent = "Signing in…";
      gateStatus.className = "status";
      try {
        const body = await api("/api/moderation/login", {
          method: "POST",
          body: JSON.stringify({ username, password }),
        });
        me = body.username;
        document.getElementById("password").value = "";
        showDash();
        await refresh();
      } catch (e) {
        gateStatus.textContent = e.message || "Sign-in failed";
        gateStatus.className = "status err";
      }
    }

    async function logout() {
      try { await api("/api/moderation/logout", { method: "POST", body: "{}" }); } catch {}
      if (timer) clearInterval(timer);
      timer = null;
      me = null;
      dash.classList.add("hidden");
      gate.classList.remove("hidden");
      gateStatus.textContent = "Signed out.";
      gateStatus.className = "status";
    }

    function showDash() {
      gate.classList.add("hidden");
      dash.classList.remove("hidden");
      who.textContent = me ? ("Signed in as " + me) : "";
      if (timer) clearInterval(timer);
      timer = setInterval(() => { if (!busy) refresh().catch(() => {}); }, 8000);
    }

    async function promoteSuggestion(originalLabel, promotedLabel, aliasCsv, statusEl, buttons) {
      busy = true;
      for (const b of buttons || []) b.disabled = true;
      if (statusEl) {
        statusEl.textContent = "Promoting…";
        statusEl.className = "status suggestion-status";
      }
      try {
        const body = { label: originalLabel };
        const edited = String(promotedLabel || "").trim();
        if (edited) body.promotedLabel = edited;
        const aliases = dedupeAliases(splitCsv(aliasCsv));
        if (aliases.length) body.aliases = aliases;
        await api("/api/catalog/topic-suggestions/promote", {
          method: "POST",
          body: JSON.stringify(body),
        });
        if (statusEl) {
          statusEl.textContent = "Promoted";
          statusEl.className = "status ok suggestion-status";
        }
        await refresh();
      } catch (e) {
        if (statusEl) {
          statusEl.textContent = e.message || "Promote failed";
          statusEl.className = "status err suggestion-status";
        }
      } finally {
        busy = false;
        for (const b of buttons || []) b.disabled = false;
      }
    }

    async function leaveSuggestion(originalLabel, statusEl, buttons) {
      busy = true;
      for (const b of buttons || []) b.disabled = true;
      if (statusEl) {
        statusEl.textContent = "Leaving…";
        statusEl.className = "status suggestion-status";
      }
      try {
        await api("/api/catalog/topic-suggestions/dismiss", {
          method: "POST",
          body: JSON.stringify({ label: originalLabel }),
        });
        if (statusEl) {
          statusEl.textContent = "Left in queue dismissed";
          statusEl.className = "status ok suggestion-status";
        }
        await refresh();
      } catch (e) {
        if (statusEl) {
          statusEl.textContent = e.message || "Leave failed";
          statusEl.className = "status err suggestion-status";
        }
      } finally {
        busy = false;
        for (const b of buttons || []) b.disabled = false;
      }
    }

    function renderSuggestions(rows) {
      if (!rows.length) {
        suggestionsEl.innerHTML = '<div class="item"><strong>Queue clear</strong><div class="hint">No pending Something else suggestions.</div></div>';
        suggestMeta.textContent = "No pending suggestions.";
        return;
      }
      suggestMeta.textContent = rows.length + " pending · newest activity first · edit label before promote";
      suggestionsEl.innerHTML = rows.map((r, i) => {
        const original = String(r.label || r.sample || r.word || "");
        const display = esc(original);
        const key = esc(original);
        const fieldId = "sug-" + i;
        return '<div class="item"><strong>Suggested:</strong> ' + display
          + '<div class="suggestion-fields">'
          + '<div><label class="hint" for="' + fieldId + '-label">Catalog label</label>'
          + '<input id="' + fieldId + '-label" class="suggestion-edit" type="text" maxlength="80" value="' + display + '" autocomplete="off" /></div>'
          + '<div><label class="hint" for="' + fieldId + '-aliases">Aliases / related words</label>'
          + '<input id="' + fieldId + '-aliases" class="suggestion-edit suggestion-aliases" type="text" placeholder="Related words, comma-separated (e.g. TV, cartoon, animation)" autocomplete="off" /></div>'
          + '</div>'
          + '<div class="hint">' + esc(r.count) + ' send' + (r.count === 1 ? '' : 's')
          + (r.lastAt ? ' · last ' + when(r.lastAt) : '')
          + (r.homeCountries && r.homeCountries.length ? ' · homes ' + esc(r.homeCountries.join(", ")) : '')
          + '</div><div class="row">'
          + '<button type="button" data-promote data-suggestion-label="' + key + '">Promote</button>'
          + '<button type="button" class="soft" data-leave data-suggestion-label="' + key + '">Leave</button>'
          + '<span class="suggestion-status status" role="status"></span>'
          + '</div></div>';
      }).join("");
      suggestionsEl.querySelectorAll("[data-promote]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const item = btn.closest(".item");
          if (!item) return;
          const originalLabel = btn.getAttribute("data-suggestion-label") || "";
          const labelInput = item.querySelector(".suggestion-edit:not(.suggestion-aliases)");
          const aliasInput = item.querySelector(".suggestion-aliases");
          const promotedLabel =
            labelInput && "value" in labelInput
              ? String(labelInput.value || "")
              : originalLabel;
          const aliasCsv =
            aliasInput && "value" in aliasInput ? String(aliasInput.value || "") : "";
          const statusEl = item.querySelector(".suggestion-status");
          const buttons = item.querySelectorAll("button");
          void promoteSuggestion(originalLabel, promotedLabel, aliasCsv, statusEl, buttons);
        });
      });
      suggestionsEl.querySelectorAll("[data-leave]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const item = btn.closest(".item");
          if (!item) return;
          const originalLabel = btn.getAttribute("data-suggestion-label") || "";
          const statusEl = item.querySelector(".suggestion-status");
          const buttons = item.querySelectorAll("button");
          void leaveSuggestion(originalLabel, statusEl, buttons);
        });
      });
    }

    function ageMs(iso) {
      const t = new Date(iso).getTime();
      return Number.isNaN(t) ? Infinity : Date.now() - t;
    }
    function ageLabel(iso) {
      const ms = ageMs(iso);
      if (!Number.isFinite(ms)) return "";
      const m = Math.floor(ms / 60000);
      if (m < 1) return "just now";
      if (m < 60) return m + "m ago";
      const h = Math.floor(m / 60);
      if (h < 24) return h + "h ago";
      return Math.floor(h / 24) + "d ago";
    }
    function isFresh(iso, windowMs) {
      return ageMs(iso) <= windowMs;
    }
    function formatUsersPosted(users, posts) {
      const u = Math.max(0, Math.floor(Number(users) || 0));
      const p = Math.max(0, Math.floor(Number(posts) || 0));
      const userWord = u === 1 ? "user" : "users";
      const postWord = p === 1 ? "photo" : "photos";
      return u + " " + userWord + " posted " + p + " " + postWord;
    }
    function distinctUploadersInPosts(postRows) {
      const seen = new Set();
      for (const row of postRows || []) {
        const key = row.userId || row.userLabel;
        if (key) seen.add(key);
      }
      return seen.size;
    }
    function renderNewPosts() {
      const windowMs = postFilter === "new" ? 30 * 60 * 1000
        : postFilter === "hour" ? 60 * 60 * 1000
        : Infinity;
      const rows = (latestPosts || []).filter((p) => isFresh(p.createdAt, windowMs));
      const summary = lastUploadSummary || {};
      const allTime = summary.allTime || {};
      const allTimeLine = "All time: " + formatUsersPosted(allTime.distinctUploaders, allTime.posts);
      let windowUsers;
      let windowPosts;
      if (postFilter === "new") {
        const w = summary.last30Minutes || {};
        windowUsers = w.distinctUploaders;
        windowPosts = w.posts;
      } else if (postFilter === "hour") {
        const w = summary.lastHour || {};
        windowUsers = w.distinctUploaders;
        windowPosts = w.posts;
      } else {
        windowPosts = rows.length;
        windowUsers = distinctUploadersInPosts(rows);
      }
      const filterLabel = postFilter === "new" ? "last 30 minutes" : postFilter === "hour" ? "last hour" : "recent feed";
      const windowLine = formatUsersPosted(windowUsers, windowPosts) + " (" + filterLabel + ")";
      newPostsMeta.textContent = windowLine + " · " + allTimeLine;
      if (!rows.length) {
        newPostsEl.innerHTML = '<div class="item"><strong>No posts in this window</strong><div class="hint">Try Last hour or All recent.</div></div>';
        return;
      }
      const visible = rows.slice(0, newPostsShown);
      const cards = visible.map((p) => {
        const theme = p.theme || "";
        const isSuggest = /^s:/i.test(theme);
        const topic = isSuggest ? theme.slice(2) : (theme || "Untitled moment");
        const fresh = isFresh(p.createdAt, 30 * 60 * 1000);
        const where = [
          p.homeCountry ? ("home " + country(p.homeCountry)) : null,
          p.captureCountry ? ("capture " + country(p.captureCountry)) : null,
        ].filter(Boolean).join(" · ") || "—";
        const label = '<div class="mod-thumb-label">' + esc(p.userLabel) + "</div>";
        const thumbCol = renderModThumb(p.photoId, p.thumbAvailable, label);
        return '<div class="item new-post-row' + (fresh ? " newish" : "") + '">'
          + thumbCol
          + "<div>"
          + (fresh ? '<span class="pill new">NEW</span> ' : "")
          + "<strong>" + esc(topic) + "</strong>"
          + (isSuggest ? ' <span class="pill suggest">Something else</span>' : "")
          + '<div class="hint">' + esc(ageLabel(p.createdAt)) + " · " + when(p.createdAt)
          + ' · <span class="mono">' + esc(p.userLabel) + "</span> · " + where
          + (p.emotion ? " · " + esc(p.emotion) : "")
          + "</div></div></div>";
      }).join("");
      const moreBtn = rows.length > newPostsShown
        ? '<div class="item"><button type="button" class="soft" id="newPostsMore">Show more (' + esc(rows.length - newPostsShown) + ")</button></div>"
        : "";
      newPostsEl.innerHTML = cards + moreBtn;
      bindEchoPartnerButtons(newPostsEl);
      const more = document.getElementById("newPostsMore");
      if (more) {
        more.addEventListener("click", () => {
          newPostsShown += THUMB_PAGE;
          renderNewPosts();
        });
      }
    }

    function lastActivityIso(u) {
      const candidates = [u.lastOpenAt, u.lastUploadAt, u.signedUpAt].filter(Boolean);
      if (!candidates.length) return null;
      let best = candidates[0];
      for (const iso of candidates) {
        if (new Date(iso).getTime() > new Date(best).getTime()) best = iso;
      }
      return best;
    }
    function renderActiveUsersSummary(summary) {
      const s = summary || {};
      const total = Math.max(0, Math.floor(Number(s.signedInAccountsTotal) || 0));
      const signIns = Math.max(0, Math.floor(Number(s.newSignInsLast7Days) || 0));
      const opens = Math.max(0, Math.floor(Number(s.uniqueAppOpenersLast7Days) || 0));
      const uploads = Math.max(0, Math.floor(Number(s.uniqueUploadersLast7Days) || 0));
      activeUsersMeta.textContent =
        total + " signed-in accounts total · "
        + signIns + " new sign-ins (7d) · "
        + opens + " opened app (7d) · "
        + uploads + " uploaded (7d)";
    }
    function renderUsers(users, summary) {
      renderActiveUsersSummary(summary);
      usersEl.innerHTML = (users || []).map((u) => {
        const last = lastActivityIso(u);
        return "<tr><td class='mono'>" + esc(u.userLabel) + "</td><td>" + country(u.homeCountry)
          + "</td><td>" + (u.signedUpAt ? when(u.signedUpAt) : "—") + "</td><td>" + esc(u.appOpenCount ?? 0)
          + "</td><td>" + esc(u.uploadCount ?? 0) + "</td><td>" + (last ? when(last) : "—") + "</td></tr>";
      }).join("") || '<tr><td colspan="6">No active users in window.</td></tr>';
    }

    function renderAudit(rows) {
      auditEl.innerHTML = (rows || []).map((a) =>
        "<tr><td>" + when(a.at) + "</td><td>" + esc(a.username)
        + "</td><td>" + esc(a.action) + "</td><td>" + esc(a.label || a.detail || "—") + "</td></tr>"
      ).join("") || '<tr><td colspan="4">No actions yet this process.</td></tr>';
    }

    async function reportedAction(photoId, action) {
      if (reportedBusy) return;
      reportedBusy = true;
      try {
        await api("/api/admin/reported-photos/" + encodeURIComponent(photoId) + "/" + action, {
          method: "POST",
          body: "{}",
        });
        await refresh();
      } catch (e) {
        reportedMeta.textContent = e.message || (action + " failed");
        reportedMeta.className = "sub status err";
      } finally {
        reportedBusy = false;
      }
    }

    function renderReported(photos, hideThreshold) {
      const threshold = Number(hideThreshold) || 3;
      reportedMeta.className = "sub";
      reportedMeta.textContent = (photos || []).length
        ? ((photos || []).length + " reported · auto-hide at " + threshold + " · most-reported first")
        : ("No reported photos · auto-hide at " + threshold);
      if (!(photos || []).length) {
        reportedPhotosEl.innerHTML = '<div class="item"><strong>Queue empty</strong><div class="hint">Reports appear here once someone flags a photo.</div></div>';
        return;
      }
      reportedPhotosEl.innerHTML = (photos || []).map((p) => {
        const reasons = (p.reasons || []).filter(Boolean);
        const reasonLine = reasons.length ? reasons.map(esc).join(" · ") : "No reason given";
        const thumb = p.thumbAvailable
          ? '<img class="reported-thumb" alt="" src="/api/admin/reported-photos/' + encodeURIComponent(p.photoId) + '/thumb" />'
          : '<div class="reported-thumb missing">No thumb</div>';
        const hidePill = p.autoHidden ? ' <span class="pill hide">Auto-hidden</span>' : "";
        return '<div class="item">'
          + '<div class="reported-row">'
          + thumb
          + '<div>'
          + '<strong>' + esc(p.reportCount) + ' report' + (p.reportCount === 1 ? "" : "s") + '</strong>'
          + hidePill
          + '<div class="hint mono">' + esc(p.photoId) + '</div>'
          + '<div class="hint">' + esc(reasonLine) + '</div>'
          + '<div class="hint">First ' + when(p.firstReportedAt) + ' · Last ' + when(p.lastReportedAt) + '</div>'
          + '</div>'
          + '<div class="row">'
          + '<button type="button" data-keep="' + esc(p.photoId) + '">Keep</button>'
          + '<button type="button" class="soft" data-remove="' + esc(p.photoId) + '">Remove</button>'
          + '</div>'
          + '</div></div>';
      }).join("");
      reportedPhotosEl.querySelectorAll("[data-keep]").forEach((btn) => {
        btn.addEventListener("click", () => reportedAction(btn.getAttribute("data-keep"), "keep"));
      });
      reportedPhotosEl.querySelectorAll("[data-remove]").forEach((btn) => {
        btn.addEventListener("click", () => {
          if (!confirm("Remove this photo permanently from the pool?")) return;
          reportedAction(btn.getAttribute("data-remove"), "remove");
        });
      });
    }

    async function removedRestore(photoId) {
      if (removedBusy) return;
      removedBusy = true;
      try {
        await api("/api/admin/removed-photos/" + encodeURIComponent(photoId) + "/restore", {
          method: "POST",
          body: "{}",
        });
        await refresh();
      } catch (e) {
        removedMeta.textContent = e.message || "restore failed";
        removedMeta.className = "sub status err";
      } finally {
        removedBusy = false;
      }
    }

    function renderRemoved(photos) {
      removedMeta.className = "sub";
      removedMeta.textContent = (photos || []).length
        ? ((photos || []).length + " removed")
        : "No removed photos";
      if (!(photos || []).length) {
        removedPhotosEl.innerHTML = '<div class="item"><strong>Queue empty</strong><div class="hint">Removed photos appear here after a moderator take-down or owner removal.</div></div>';
        return;
      }
      removedPhotosEl.innerHTML = (photos || []).map((p) => {
        const reasons = (p.reasons || []).filter(Boolean);
        const reasonLine = reasons.length ? reasons.map(esc).join(" · ") : "No reason given";
        const thumb = p.thumbAvailable
          ? '<img class="reported-thumb" alt="" src="/api/admin/removed-photos/' + encodeURIComponent(p.photoId) + '/thumb" />'
          : '<div class="reported-thumb missing">No thumb</div>';
        const restoreBtn = p.status === "removed"
          ? '<button type="button" data-restore="' + esc(p.photoId) + '">Restore</button>'
          : "";
        return '<div class="item">'
          + '<div class="reported-row">'
          + thumb
          + '<div>'
          + '<strong>' + esc(p.status) + '</strong>'
          + ' · ' + esc(p.reportCount) + ' report' + (p.reportCount === 1 ? "" : "s")
          + '<div class="hint mono">' + esc(p.photoId) + '</div>'
          + '<div class="hint">' + esc(reasonLine) + '</div>'
          + '<div class="hint">Uploaded ' + when(p.createdAt) + '</div>'
          + '</div>'
          + '<div class="row">'
          + restoreBtn
          + '</div>'
          + '</div></div>';
      }).join("");
      removedPhotosEl.querySelectorAll("[data-restore]").forEach((btn) => {
        btn.addEventListener("click", () => removedRestore(btn.getAttribute("data-restore")));
      });
    }

    async function refresh() {
      liveStatus.textContent = "Refreshing…";
      liveStatus.className = "status";
      const [activity, suggestions, audit, matching, presentation, dailyTopic, androidLatest, catalog, reported, removed, topicPushStatus] = await Promise.all([
        api("/api/admin/activity"),
        api("/api/admin/topic-suggestions"),
        api("/api/moderation/audit"),
        api("/api/admin/matching"),
        api("/api/admin/match-presentation"),
        api("/api/admin/daily-topic"),
        api("/api/admin/android-latest"),
        api("/api/admin/catalog"),
        api("/api/admin/reported-photos").catch((err) => ({ photos: [], hideThreshold: 3, error: err })),
        api("/api/admin/removed-photos").catch((err) => ({ photos: [], error: err })),
        api("/api/moderation/push/topic-status"),
      ]);
      latestPosts = activity.posts || [];
      lastUploadSummary = activity.uploadSummary || null;
      renderUsers(activity.users || [], activity.activeUsersSummary || null);
      renderSuggestions(suggestions.suggestions || []);
      renderAudit(audit.entries || []);
      renderReported(reported.photos || [], reported.hideThreshold);
      renderRemoved(removed.photos || []);
      if (matching && matching.defaults) matchDefaults = matching.defaults;
      fillMatching(matching);
      renderPresentation(presentation);
      await loadPhotoEchoTags();
      renderNewPosts();
      renderPresentation(presentation);
      fillDailyTopic(dailyTopic || { topics: [] });
      fillTopicPush(topicPushStatus || {});
      fillAndroidLatest(androidLatest || {});
      fillCatalog(catalog || { topics: [], emotions: [] });
      liveStatus.textContent = "Updated " + when(activity.fetchedAt || new Date().toISOString()) + " · auto-refresh 8s";
      liveStatus.className = "status ok";
    }

    document.getElementById("toggleMatchRanking").addEventListener("click", () => {
      matchRankingOpen = !matchRankingOpen;
      const panel = document.getElementById("matchRankingPanel");
      const btn = document.getElementById("toggleMatchRanking");
      if (panel) panel.classList.toggle("hidden", !matchRankingOpen);
      if (btn) {
        btn.setAttribute("aria-expanded", matchRankingOpen ? "true" : "false");
        btn.textContent = matchRankingOpen ? "Hide match ranking" : "Match ranking";
      }
    });
    document.getElementById("echoPartnerClose").addEventListener("click", () => closeEchoPartnerModal());
    document.getElementById("echoPartnerModal").addEventListener("click", (e) => {
      if (e.target && e.target.id === "echoPartnerModal") closeEchoPartnerModal();
    });
    document.getElementById("dash").addEventListener("click", onDashboardThumbClick);
    document.getElementById("echoPartnerModal").addEventListener("click", onDashboardThumbClick);
    document.getElementById("modPhotoLightboxClose").addEventListener("click", () => closeModPhotoLightbox());
    document.getElementById("modPhotoLightbox").addEventListener("click", (e) => {
      if (e.target && e.target.id === "modPhotoLightbox") closeModPhotoLightbox();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key !== "Escape") return;
      const lb = document.getElementById("modPhotoLightbox");
      if (lb && !lb.classList.contains("hidden")) {
        closeModPhotoLightbox();
      }
    });

    document.getElementById("login").addEventListener("click", () => login());
    document.getElementById("logout").addEventListener("click", () => logout());
    document.getElementById("refresh").addEventListener("click", () => refresh().catch((e) => {
      if (e.status === 401 || e.status === 403) logout();
      liveStatus.textContent = e.message || "Refresh failed";
      liveStatus.className = "status err";
    }));
    document.getElementById("matchSave").addEventListener("click", () => saveMatching());
    document.getElementById("matchReset").addEventListener("click", () => resetMatching());
    document.getElementById("dailyTopicSave").addEventListener("click", () => saveDailyTopic());
    document.getElementById("dailyTopicClear").addEventListener("click", () => clearDailyTopic());
    document.getElementById("topicPushRefresh").addEventListener("click", () => {
      loadTopicPushStatus().then(() => refreshTopicPushDraftFromStatus()).catch((e) => {
        const status = document.getElementById("topicPushStatus");
        status.textContent = (e && e.message) || "Refresh failed";
        status.className = "status err";
      });
    });
    document.getElementById("topicPushSend").addEventListener("click", () => sendTopicPush());
    document.getElementById("topicPushTitle").addEventListener("input", () => topicPushUpdatePreview());
    document.getElementById("topicPushBody").addEventListener("input", () => topicPushUpdatePreview());
    document.getElementById("androidLatestSave").addEventListener("click", () => saveAndroidLatest());
    document.getElementById("androidLatestClear").addEventListener("click", () => clearAndroidLatest());
    document.getElementById("catTopicSave").addEventListener("click", () => saveCatalogTopic());
    document.getElementById("catEmotionSave").addEventListener("click", () => saveCatalogEmotion());
    document.getElementById("password").addEventListener("keydown", (e) => { if (e.key === "Enter") login(); });
    document.querySelectorAll("[data-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        postFilter = btn.getAttribute("data-filter") || "new";
        newPostsShown = THUMB_PAGE;
        document.querySelectorAll("[data-filter]").forEach((b) => b.classList.toggle("active", b === btn));
        renderNewPosts();
      });
    });

    api("/api/moderation/me").then((body) => {
      if (body && body.username) {
        me = body.username;
        showDash();
        return refresh();
      }
    }).catch(() => {});
  </script>
</body>
</html>`;

export function sendModerationPage(_req: Request, res: Response): void {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Robots-Tag", "noindex, nofollow");
  res.type("html").send(PAGE);
}

// HTML shell is public; data APIs require an authenticated moderator session.
router.get("/moderation", sendModerationPage);

router.get("/moderation/me", (req, res) => {
  const session = readModeratorSession(req);
  if (!session) {
    res.status(401).json({ error: "authentication required" });
    return;
  }
  res.json({ username: session.username, configured: moderationAuthConfigured() });
});

router.post("/moderation/login", moderationLoginRateLimiter, (req, res) => {
  if (!moderationAuthConfigured()) {
    res.status(503).json({
      error:
        "moderator logins are not configured (set MODERATOR_ACCOUNTS and MODERATION_SESSION_SECRET)",
    });
    return;
  }
  const body = (req.body ?? {}) as { username?: unknown; password?: unknown };
  const username = typeof body.username === "string" ? body.username : "";
  const password = typeof body.password === "string" ? body.password : "";
  const account = verifyModeratorPassword(username, password);
  if (!account) {
    res.status(401).json({ error: "invalid username or password" });
    return;
  }
  const token = createModeratorSessionToken(account.username);
  if (!token) {
    res.status(503).json({ error: "session secret missing" });
    return;
  }
  setModeratorSessionCookie(res, token);
  recordModerationAudit({ username: account.username, action: "login" });
  res.json({ ok: true, username: account.username });
});

router.post("/moderation/logout", (req, res) => {
  const session = readModeratorSession(req);
  if (session) {
    recordModerationAudit({ username: session.username, action: "logout" });
  }
  clearModeratorSessionCookie(res);
  res.json({ ok: true });
});

router.get("/moderation/audit", (req, res) => {
  const session = readModeratorSession(req);
  if (!session) {
    res.status(401).json({ error: "authentication required" });
    return;
  }
  res.set("Cache-Control", "private, no-store");
  res.json({ entries: listModerationAudit(80), fetchedAt: new Date().toISOString() });
});

export default router;
