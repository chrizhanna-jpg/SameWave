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
    .reported-thumb { width: 72px; height: 72px; border-radius: 10px; object-fit: cover; background: var(--soft); border: 1px solid var(--line); }
    .reported-thumb.missing { display: flex; align-items: center; justify-content: center; font-size: 11px; color: var(--muted); }
    .pill.hide { background: #fde8e4; color: var(--danger, #a33); }
  .usage-wrap { display: grid; gap: 14px; }
    .usage-service { border: 1px solid var(--line); border-radius: 14px; padding: 14px; background: #fff; }
    .usage-service.warn { border-color: #c97a2a88; box-shadow: inset 3px 0 0 var(--warn); }
    .usage-service.disconnected { opacity: 0.85; }
    .usage-head { display: flex; justify-content: space-between; gap: 10px; flex-wrap: wrap; align-items: baseline; margin-bottom: 10px; font-family: ui-sans-serif, system-ui, sans-serif; }
    .usage-head strong { font-size: 16px; }
    .usage-metric { margin-bottom: 12px; }
    .usage-metric:last-child { margin-bottom: 0; }
    .usage-metric .lab { display: flex; justify-content: space-between; gap: 8px; font-family: ui-sans-serif, system-ui, sans-serif; font-size: 12px; color: var(--muted); margin-bottom: 4px; }
    .usage-metric .lab span.pct { font-weight: 600; color: var(--ink); }
    .usage-metric .lab span.pct.warn { color: var(--warn); }
    .usage-bar { height: 8px; border-radius: 999px; background: var(--soft); overflow: hidden; }
    .usage-bar > i { display: block; height: 100%; border-radius: 999px; background: var(--ok); max-width: 100%; }
    .usage-bar > i.warn { background: var(--warn); }
    .usage-bar > i.over { background: var(--danger); }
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

      <section class="panel" id="usagePanel">
        <div class="meta" style="margin-bottom:8px">
          <h2 style="margin:0">Usage &amp; limits</h2>
          <span id="usageMeta" class="status">Loading…</span>
        </div>
        <p class="sub">Free-tier caps for Neon, Render, Cloudflare R2, and optional EAS. Read-only; refreshes about every 10 minutes server-side. <span class="mono">GET /api/admin/usage-limits</span></p>
        <p id="usageSetupHint" class="sub hidden" style="margin-top:0"></p>
        <div id="usageServices" class="usage-wrap"></div>
      </section>

      <div class="grid">
        <section class="panel">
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
          <div class="hint" id="dailyTopicHint" style="font-family:ui-sans-serif,system-ui,sans-serif;font-size:12px;color:var(--muted);margin-bottom:10px;">Loading…</div>
          <div class="row">
            <button id="dailyTopicSave" type="button">Save override</button>
            <button id="dailyTopicClear" class="soft" type="button">Clear override</button>
            <span id="dailyTopicStatus" class="status"></span>
          </div>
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
          <p class="sub">Who has posted in the last 7 days (home country).</p>
          <div style="overflow:auto">
            <table>
              <thead><tr><th>User</th><th>Home</th><th>Last post</th><th>Posts</th></tr></thead>
              <tbody id="users"></tbody>
            </table>
          </div>
        </section>
      </div>
    </section>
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
    const byUserEl = document.getElementById("byUser");
    const auditEl = document.getElementById("audit");
    const suggestMeta = document.getElementById("suggestMeta");
    const reportedPhotosEl = document.getElementById("reportedPhotos");
    const reportedMeta = document.getElementById("reportedMeta");
    const usageMeta = document.getElementById("usageMeta");
    const usageServicesEl = document.getElementById("usageServices");
    let timer = null;
    let usageTimer = null;
    let usageFetchedAt = 0;
    const USAGE_CLIENT_MS = 600000;
    let busy = false;
    let me = null;
    let reportedBusy = false;
    let postFilter = "new";
    let latestPosts = [];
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

    function renderPresentation(stats) {
      if (!stats) return;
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
      byUserEl.innerHTML = rows.map((u) =>
        "<tr><td class='mono'>" + esc(u.userLabel) + "</td>"
        + "<td>" + esc(u.photosSentToday) + "</td>"
        + "<td>" + esc(u.photosSentLast7Days) + "</td>"
        + "<td>" + esc(u.photosSentAllTime) + "</td>"
        + "<td>" + esc(u.ripplesSentAllTime) + (u.ripplesSentLast7Days ? " <span class='pill'>" + esc(u.ripplesSentLast7Days) + " /7d</span>" : "") + "</td>"
        + "<td>" + esc(u.ripplesReceivedAllTime) + (u.ripplesReceivedLast7Days ? " <span class='pill'>" + esc(u.ripplesReceivedLast7Days) + " /7d</span>" : "") + "</td>"
        + "<td>" + esc(u.wavesAllTime) + (u.wavesLast7Days ? " <span class='pill'>" + esc(u.wavesLast7Days) + " /7d</span>" : "") + "</td></tr>"
      ).join("") || '<tr><td colspan="7">No Match deliveries recorded yet.</td></tr>';
    }

    function fillDailyTopic(body) {
      const select = document.getElementById("dailyTopicSelect");
      const hint = document.getElementById("dailyTopicHint");
      const topics = body.topics || [];
      const current = body.overrideTopicId || "";
      const prev = select.value;
      select.innerHTML = '<option value="">— UTC rotation (no override) —</option>' +
        topics.map((t) => '<option value="' + esc(t.id) + '">' + esc(t.label) + " (" + esc(t.id) + ")</option>").join("");
      select.value = current || prev || "";
      if (current) {
        hint.textContent = "Active override: " + (body.label || current) + (body.updatedAt ? (" · set " + when(body.updatedAt)) : "");
      } else {
        hint.textContent = "No override — everyone sees the UTC Daily topic rotation.";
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
      } catch (e) {
        status.textContent = e.message || "Clear failed";
        status.className = "status err";
      }
    }

    function splitCsv(raw) {
      return String(raw || "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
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
      if (usageTimer) clearInterval(usageTimer);
      usageTimer = setInterval(() => { refreshUsage(true).catch(() => {}); }, USAGE_CLIENT_MS);
    }

    async function promote(label) {
      busy = true;
      try {
        await api("/api/catalog/topic-suggestions/promote", { method: "POST", body: JSON.stringify({ label }) });
        await refresh();
      } catch (e) {
        liveStatus.textContent = e.message || "Promote failed";
        liveStatus.className = "status err";
      } finally { busy = false; }
    }

    async function leave(label) {
      busy = true;
      try {
        await api("/api/catalog/topic-suggestions/dismiss", { method: "POST", body: JSON.stringify({ label }) });
        await refresh();
      } catch (e) {
        liveStatus.textContent = e.message || "Leave failed";
        liveStatus.className = "status err";
      } finally { busy = false; }
    }

    function renderSuggestions(rows) {
      if (!rows.length) {
        suggestionsEl.innerHTML = '<div class="item"><strong>Queue clear</strong><div class="hint">No pending Something else suggestions.</div></div>';
        suggestMeta.textContent = "No pending suggestions.";
        return;
      }
      suggestMeta.textContent = rows.length + " pending · newest activity first";
      suggestionsEl.innerHTML = rows.map((r) => {
        const label = esc(r.label || r.sample || r.word);
        const raw = JSON.stringify(r.label || r.sample || r.word);
        return '<div class="item"><strong>' + label + '</strong>'
          + '<div class="hint">' + esc(r.count) + ' send' + (r.count === 1 ? '' : 's')
          + (r.lastAt ? ' · last ' + when(r.lastAt) : '')
          + (r.homeCountries && r.homeCountries.length ? ' · homes ' + esc(r.homeCountries.join(", ")) : '')
          + '</div><div class="row">'
          + '<button type="button" data-promote=' + raw + '>Promote</button>'
          + '<button type="button" class="soft" data-leave=' + raw + '>Leave</button>'
          + '</div></div>';
      }).join("");
      suggestionsEl.querySelectorAll("[data-promote]").forEach((btn) => {
        btn.addEventListener("click", () => promote(JSON.parse(btn.getAttribute("data-promote"))));
      });
      suggestionsEl.querySelectorAll("[data-leave]").forEach((btn) => {
        btn.addEventListener("click", () => leave(JSON.parse(btn.getAttribute("data-leave"))));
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
    function renderNewPosts() {
      const windowMs = postFilter === "new" ? 30 * 60 * 1000
        : postFilter === "hour" ? 60 * 60 * 1000
        : Infinity;
      const rows = (latestPosts || []).filter((p) => isFresh(p.createdAt, windowMs));
      const freshCount = (latestPosts || []).filter((p) => isFresh(p.createdAt, 30 * 60 * 1000)).length;
      newPostsMeta.textContent = freshCount
        ? (freshCount + " post" + (freshCount === 1 ? "" : "s") + " in the last 30 minutes · showing " + (postFilter === "new" ? "New (30m)" : postFilter === "hour" ? "Last hour" : "All recent"))
        : "No posts in the last 30 minutes — widen the filter or wait for the next poll.";
      if (!rows.length) {
        newPostsEl.innerHTML = '<div class="item"><strong>No posts in this window</strong><div class="hint">Try Last hour or All recent.</div></div>';
        return;
      }
      newPostsEl.innerHTML = rows.map((p) => {
        const theme = p.theme || "";
        const isSuggest = /^s:/i.test(theme);
        const topic = isSuggest ? theme.slice(2) : (theme || "Untitled moment");
        const fresh = isFresh(p.createdAt, 30 * 60 * 1000);
        const where = [
          p.homeCountry ? ("home " + country(p.homeCountry)) : null,
          p.captureCountry ? ("capture " + country(p.captureCountry)) : null,
        ].filter(Boolean).join(" · ") || "—";
        return '<div class="item' + (fresh ? " newish" : "") + '">'
          + (fresh ? '<span class="pill new">NEW</span> ' : "")
          + "<strong>" + esc(topic) + "</strong>"
          + (isSuggest ? ' <span class="pill suggest">Something else</span>' : "")
          + '<div class="hint">' + esc(ageLabel(p.createdAt)) + " · " + when(p.createdAt)
          + ' · <span class="mono">' + esc(p.userLabel) + "</span> · " + where
          + (p.emotion ? " · " + esc(p.emotion) : "")
          + "</div></div>";
      }).join("");
    }

    function renderUsers(users) {
      usersEl.innerHTML = (users || []).map((u) =>
        "<tr><td class='mono'>" + esc(u.userLabel) + "</td><td>" + country(u.homeCountry)
        + "</td><td>" + when(u.lastPostAt) + "</td><td>" + esc(u.postCount) + "</td></tr>"
      ).join("") || '<tr><td colspan="4">No active users in window.</td></tr>';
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

    function renderUsageLimits(payload) {
      if (!payload || !usageServicesEl) return;
      const setupHintEl = document.getElementById("usageSetupHint");
      if (setupHintEl) {
        if (payload.setupHint) {
          setupHintEl.textContent = payload.setupHint;
          setupHintEl.classList.remove("hidden");
        } else {
          setupHintEl.textContent = "";
          setupHintEl.classList.add("hidden");
        }
      }
      const services = payload.services || [];
      const metaBits = ["Updated " + when(payload.fetchedAt || new Date().toISOString())];
      if (payload.fromCache) metaBits.push("cached");
      if (payload.cacheExpiresAt) metaBits.push("until " + when(payload.cacheExpiresAt));
      usageMeta.textContent = metaBits.join(" · ");
      usageMeta.className = "status ok";
      if (!services.length) {
        usageServicesEl.innerHTML = '<div class="item"><strong>No usage data</strong></div>';
        return;
      }
      usageServicesEl.innerHTML = services.map((svc) => {
        const disconnected = svc.status === "disconnected";
        const svcClass = disconnected ? "usage-service disconnected" : (svc.status === "warn" ? "usage-service warn" : "usage-service");
        const head = '<div class="usage-head"><strong>' + esc(svc.name) + '</strong>'
          + '<span class="pill">' + esc(svc.plan) + '</span></div>';
        if (disconnected) {
          return '<div class="' + svcClass + '">' + head
            + '<p class="sub" style="margin:0">Not connected — ' + esc(svc.disconnectedReason || "token missing") + '</p>'
            + (svc.link ? '<p class="hint"><a href="' + esc(svc.link) + '" target="_blank" rel="noopener">Open provider</a></p>' : "")
            + '</div>';
        }
        const resetLine = '<div class="hint">Resets ' + esc(svc.resetLabel || "—") + '</div>';
        const metrics = (svc.metrics || []).map((m) => {
          const pct = m.percent != null ? m.percent : null;
          const pctClass = m.warn ? "pct warn" : "pct";
          const barClass = pct === null ? "" : (pct >= 100 ? "over" : (m.warn ? "warn" : ""));
          const width = pct === null ? "0" : String(Math.min(100, pct));
          const pctLabel = pct === null ? "—" : (pct + "%");
          return '<div class="usage-metric"><div class="lab"><span>' + esc(m.label) + '</span>'
            + '<span>' + esc(m.usedLabel) + ' / ' + esc(m.limitLabel) + ' · <span class="' + pctClass + '">' + pctLabel + '</span></span></div>'
            + '<div class="usage-bar"><i class="' + barClass + '" style="width:' + width + '%"></i></div></div>';
        }).join("");
        const note = svc.note ? '<p class="hint" style="margin:8px 0 0">' + esc(svc.note) + '</p>' : "";
        const link = svc.link ? '<p class="hint" style="margin:4px 0 0"><a href="' + esc(svc.link) + '" target="_blank" rel="noopener">Billing / dashboard</a></p>' : "";
        return '<div class="' + svcClass + '">' + head + resetLine + metrics + note + link + '</div>';
      }).join("");
    }

    async function refreshUsage(force) {
      const now = Date.now();
      if (!force && usageFetchedAt && now - usageFetchedAt < USAGE_CLIENT_MS) return;
      try {
        const body = await api("/api/admin/usage-limits");
        renderUsageLimits(body);
        usageFetchedAt = now;
      } catch (e) {
        if (usageMeta) {
          usageMeta.textContent = e.message || "Usage unavailable";
          usageMeta.className = "status err";
        }
      }
    }

    async function refresh() {
      liveStatus.textContent = "Refreshing…";
      liveStatus.className = "status";
      const [activity, suggestions, audit, matching, presentation, dailyTopic, androidLatest, catalog, reported] = await Promise.all([
        api("/api/admin/activity"),
        api("/api/admin/topic-suggestions"),
        api("/api/moderation/audit"),
        api("/api/admin/matching"),
        api("/api/admin/match-presentation"),
        api("/api/admin/daily-topic"),
        api("/api/admin/android-latest"),
        api("/api/admin/catalog"),
        api("/api/admin/reported-photos"),
      ]);
      latestPosts = activity.posts || [];
      renderNewPosts();
      renderUsers(activity.users || []);
      renderSuggestions(suggestions.suggestions || []);
      renderAudit(audit.entries || []);
      renderReported(reported.photos || [], reported.hideThreshold);
      if (matching && matching.defaults) matchDefaults = matching.defaults;
      fillMatching(matching);
      renderPresentation(presentation);
      fillDailyTopic(dailyTopic || { topics: [] });
      fillAndroidLatest(androidLatest || {});
      fillCatalog(catalog || { topics: [], emotions: [] });
      liveStatus.textContent = "Updated " + when(activity.fetchedAt || new Date().toISOString()) + " · auto-refresh 8s";
      liveStatus.className = "status ok";
      void refreshUsage(false);
    }

    document.getElementById("login").addEventListener("click", () => login());
    document.getElementById("logout").addEventListener("click", () => logout());
    document.getElementById("refresh").addEventListener("click", () => {
      refreshUsage(true).catch(() => {});
      refresh().catch((e) => {
        if (e.status === 401 || e.status === 403) logout();
        liveStatus.textContent = e.message || "Refresh failed";
        liveStatus.className = "status err";
      });
    });
    document.getElementById("matchSave").addEventListener("click", () => saveMatching());
    document.getElementById("matchReset").addEventListener("click", () => resetMatching());
    document.getElementById("dailyTopicSave").addEventListener("click", () => saveDailyTopic());
    document.getElementById("dailyTopicClear").addEventListener("click", () => clearDailyTopic());
    document.getElementById("androidLatestSave").addEventListener("click", () => saveAndroidLatest());
    document.getElementById("androidLatestClear").addEventListener("click", () => clearAndroidLatest());
    document.getElementById("catTopicSave").addEventListener("click", () => saveCatalogTopic());
    document.getElementById("catEmotionSave").addEventListener("click", () => saveCatalogEmotion());
    document.getElementById("password").addEventListener("keydown", (e) => { if (e.key === "Enter") login(); });
    document.querySelectorAll("[data-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        postFilter = btn.getAttribute("data-filter") || "new";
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

router.post("/moderation/login", (req, res) => {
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
