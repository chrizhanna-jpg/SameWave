import express, { type Express, type Request, type Response } from "express";
import cookieParser from "cookie-parser";
import cors from "cors";
import helmet from "helmet";
import { apiRateLimitMiddleware } from "./lib/apiRateLimit";
import pinoHttp from "pino-http";
import { clerkMiddleware } from "@clerk/express";
import { publishableKeyFromHost } from "@clerk/shared/keys";
import { HealthCheckResponse } from "@workspace/api-zod";
import router from "./routes";
import legalRouter, {
  sendCsaePage,
  sendDataDeletionPage,
  sendPrivacyPage,
  sendTermsPage,
} from "./routes/legal";
import moderationPageRouter, {
  sendModerationPage,
} from "./routes/moderationPage";
import moderationPushRouter from "./routes/moderation";
import { getAndroidLatestDebugInfo } from "./androidLatest";
import {
  DEFAULT_MATCHING_CONFIG,
  getMatchingConfig,
  matchingConfigPublicBody,
} from "./lib/matchingConfig";
import { resolveDailyTopicPublic } from "./lib/dailyTopicResolve";
import { resolveAndroidLatestWithOverride } from "./lib/androidLatestOverride";
import { getPresetCatalogPublic } from "./lib/presetCatalog";
import { logger } from "./lib/logger";
import {
  CLERK_PROXY_PATH,
  clerkProxyMiddleware,
  getClerkProxyHost,
} from "./middlewares/clerkProxyMiddleware";
import { sql } from "drizzle-orm";
import { db } from "@workspace/db";
import { getOpenAIEnv } from "./lib/openaiEnv";
import { getDeckPreviewSchemaStatus } from "./lib/ensureDeckPreviewSchema";
import { photoUploadBodyParser } from "./lib/photoLimits";
import { generalApiRateLimiter } from "./middlewares/rateLimit";

const app: Express = express();

// Render (and other reverse proxies) — rate limits, logs, and req.ip need the client IP.
app.set("trust proxy", 1);

// Liveness only — registered before Clerk, logging, or DB so /api/healthz works
// on hosts (e.g. Render) even when CLERK_* is not set yet.
const sendHealthOk = (_req: Request, res: Response) => {
  res.json(HealthCheckResponse.parse({ status: "ok" }));
};
app.get("/healthz", sendHealthOk);
app.get("/api/healthz", sendHealthOk);
// Aliases for Play Console / ops docs that reference `/api/health`.
app.get("/health", sendHealthOk);
app.get("/api/health", sendHealthOk);
// Visiting `http://<lan-ip>:8787/` in a browser hits `/`; without this, the
// request falls through to `clerkMiddleware` and throws if `CLERK_SECRET_KEY`
// isn't set yet — misleading when you're only checking reachability / firewall.
app.get("/", (_req, res) => {
  res.redirect(302, "/api/healthz");
});

// Moderator web screen (HTML). Data APIs still require an individual login.
app.get("/moderation", sendModerationPage);
app.get("/api/moderation", sendModerationPage);

// Public read-only config — must run before clerkMiddleware so it still works
// when Clerk env is missing or misconfigured (middleware can return 500 otherwise).
app.get("/api/public/clerk-config", (_req, res) => {
  res.json({
    publishableKey: process.env.CLERK_PUBLISHABLE_KEY ?? null,
  });
});

// Play Store update nudge — latest Android build the API knows about.
// Resolve: DB override (moderator) → env/file. Shape unchanged for build 57.
// features.* flags are remote switches (default off) flipped via Render env.
app.get("/api/public/app-config", async (req, res) => {
  // Registered before app.use(cors(...)) so set ACAO here for browser Metro.
  const origin = typeof req.headers.origin === "string" ? req.headers.origin : "*";
  res.set("Access-Control-Allow-Origin", origin);
  res.set("Vary", "Origin");
  try {
    const { latestVersionCode, latestVersionName, updateMessage } =
      await resolveAndroidLatestWithOverride();
    const defaultInvite =
      "https://play.google.com/store/apps/details?id=echo.samewaveripple.app";
    const playStoreUrl =
      process.env.ANDROID_PLAY_STORE_URL?.trim() || defaultInvite;
    // Invite prompt link (closed-test+). Build 57 ignores unknown top-level fields.
    // Empty INVITE_URL hides the prompt; unset → Play Store listing.
    const inviteEnv = process.env.INVITE_URL?.trim();
    const inviteUrl =
      inviteEnv === ""
        ? null
        : inviteEnv || playStoreUrl;
    res.set("Cache-Control", "public, max-age=30");
    res.json({
      android: {
        latestVersionCode,
        latestVersionName,
        playStoreUrl,
        ...(updateMessage ? { updateMessage } : {}),
      },
      inviteUrl,
      features: {
        // Render: FEATURE_RECORD_SOUND=1 to show "Record a sound" on Ripple.
        recordSound: process.env.FEATURE_RECORD_SOUND?.trim() === "1",
      },
    });
  } catch (err) {
    logger.warn({ err }, "app-config resolve failed");
    res.status(500).json({ error: "app-config failed" });
  }
});

// Match ranking weights + showAll — public, read-only.
// Resolve: DB settings → env → defaults. Cache-Control 30s; server cache ~20s.
// Build 57 expects exactly { showAll, weights }.
app.get("/api/config/matching", async (_req, res) => {
  try {
    const resolved = await getMatchingConfig();
    res.set("Cache-Control", "public, max-age=30");
    res.json(matchingConfigPublicBody(resolved));
  } catch (err) {
    logger.warn({ err }, "matching config resolve failed; serving defaults");
    res.set("Cache-Control", "public, max-age=30");
    res.json(matchingConfigPublicBody(DEFAULT_MATCHING_CONFIG));
  }
});

// Daily topic override — public, read-only. Build 57 ignores this endpoint.
// Shape: { overrideTopicId: string | null }. Cache-Control 30s; server ~20s.
app.get("/api/config/daily-topic", async (_req, res) => {
  try {
    const body = await resolveDailyTopicPublic();
    res.set("Cache-Control", "public, max-age=30");
    res.json(body);
  } catch (err) {
    logger.warn({ err }, "daily topic resolve failed; serving null");
    res.set("Cache-Control", "public, max-age=30");
    res.json({
      overrideTopicId: null,
      automatedTopicId: null,
      automatedFeelingId: null,
      automationEnabled: false,
    });
  }
});

// Extra Topics + Feelings — public, read-only. Build 57 ignores this endpoint.
// Shape: { topics: [...], emotions: [...] } (active rows only). Cache ~30s.
app.get("/api/config/catalog", async (_req, res) => {
  try {
    const body = await getPresetCatalogPublic();
    res.set("Cache-Control", "public, max-age=30");
    res.json(body);
  } catch (err) {
    logger.warn({ err }, "preset catalog resolve failed; serving empty");
    res.set("Cache-Control", "public, max-age=30");
    res.json({ topics: [], emotions: [] });
  }
});

// DB + secret/key presence booleans — helps diagnose Atlas (SQL); no secrets in JSON.
// Mounted before clerkMiddleware like `/api/public/clerk-config`.
app.get("/api/public/backend-status", async (_req, res) => {
  try {
    const clerkSecretConfigured = !!process.env.CLERK_SECRET_KEY?.trim();
    const clerkPublishableConfigured = !!process.env.CLERK_PUBLISHABLE_KEY?.trim();
    const { apiKey } = getOpenAIEnv();
    const androidLatest = getAndroidLatestDebugInfo();

    let databaseReachable = false;
    let databaseError: string | null = null;
    let deckPreviewColumnsReady = false;
    let deckPreviewsMissing = -1;
    try {
      await db.execute(sql`SELECT 1`);
      databaseReachable = true;
      const deck = await getDeckPreviewSchemaStatus();
      deckPreviewColumnsReady = deck.columnsReady;
      deckPreviewsMissing = deck.missingPreviewCount;
    } catch (err) {
      databaseError =
        err instanceof Error
          ? err.message.replace(/\s+/g, " ").trim().slice(0, 220)
          : "database check failed";
    }

    res.json({
      timestamp: Date.now(),
      databaseReachable,
      databaseError,
      clerkSecretConfigured,
      clerkPublishableConfigured,
      openAiConfigured: apiKey.length > 0,
      androidLatestVersionCode: androidLatest.resolved.latestVersionCode,
      androidLatestVersionName: androidLatest.resolved.latestVersionName,
      androidLatestUsingDefaults: androidLatest.usingDefaults,
      androidLatestBundledConfigLoaded: androidLatest.bundledConfigLoaded,
      androidLatestEnvVersionCode: androidLatest.envVersionCode,
      androidLatestFileVersionCode: androidLatest.fileVersionCode,
      deckPreviewColumnsReady,
      deckPreviewsMissing,
    });
  } catch (err) {
    logger.error({ err }, "backend-status handler failed");
    res.status(200).json({
      timestamp: Date.now(),
      databaseReachable: false,
      databaseError:
        err instanceof Error
          ? err.message.replace(/\s+/g, " ").trim().slice(0, 220)
          : "status check failed",
      clerkSecretConfigured: !!process.env.CLERK_SECRET_KEY?.trim(),
      clerkPublishableConfigured: !!process.env.CLERK_PUBLISHABLE_KEY?.trim(),
      openAiConfigured: !!getOpenAIEnv().apiKey,
      degraded: true,
    });
  }
});

// Play / store crawlers often use paths without the /api prefix — serve the same
// HTML here so declared URLs never 404 (fixes "privacy policy page not found").
app.get("/privacy", (_req, res) => {
  sendPrivacyPage(res);
});
app.get("/data-deletion", (_req, res) => {
  sendDataDeletionPage(res);
});
app.get("/account-deletion", (_req, res) => {
  sendDataDeletionPage(res);
});
app.get("/delete-account-data", (_req, res) => {
  sendDataDeletionPage(res);
});
app.get("/delete-account", (_req, res) => {
  sendDataDeletionPage(res);
});
app.get("/robots.txt", (_req, res) => {
  res.type("text/plain");
  res.send("User-agent: *\nAllow: /\n");
});
app.get("/terms", (_req, res) => {
  sendTermsPage(res);
});
app.get("/csae", (_req, res) => {
  sendCsaePage(res);
});

app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
  }),
);

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);

// Clerk Frontend API proxy — must run BEFORE the JSON body parser so the
// proxy can stream raw bytes to Clerk. No-op in dev (Clerk dev instances
// don't go through the proxy).
app.use(CLERK_PROXY_PATH, clerkProxyMiddleware());

app.use(
  cors({
    credentials: true,
    origin: true,
    allowedHeaders: [
      "Authorization",
      "Content-Type",
      "X-Device-Id",
      "X-SameWave-Direct-Images",
    ],
  }),
);
app.use(cookieParser());
// After trust proxy + helmet. Health and public boot config are registered
// above and never reach this limiter. standardHeaders + JSON 429.
app.use(apiRateLimitMiddleware);
// Upload route parses itself first (5 MB original, with base64 headroom) and
// answers 413 in JSON. Other routes keep the 12 MB JSON limit.
app.use(photoUploadBodyParser);
app.use(express.json({ limit: "12mb" }));
app.use(express.urlencoded({ extended: true, limit: "12mb" }));

app.use(generalApiRateLimiter);

// Play / store policy pages — before clerkMiddleware so crawlers always get HTML 200.
app.use("/api", legalRouter);

// Moderator login / audit / HTML helpers (session cookie). Dashboard data is
// gated inside these handlers and the /api/admin/* routes.
app.use("/api", moderationPageRouter);
app.use("/api", moderationPushRouter);

// Resolve the publishable key from the incoming request host so the same
// server can serve multiple Clerk custom domains. Falls back to
// CLERK_PUBLISHABLE_KEY when the host doesn't map to a custom domain.
//
// getClerkProxyHost is shared with clerkProxyMiddleware so that both
// halves of the auth setup agree on which hostname is canonical.
//
// Without `CLERK_SECRET_KEY`, `@clerk/express` rejects every request (500).
// Locally you may omit it while testing Postgres + public reads (Atlas health).
// Bearer-protected handlers still gate via resolveUserFromRequest → 401.
const clerkSecretKey = process.env.CLERK_SECRET_KEY?.trim();
if (clerkSecretKey) {
  app.use(
    clerkMiddleware((req) => ({
      publishableKey: publishableKeyFromHost(
        getClerkProxyHost(req) ?? "",
        process.env.CLERK_PUBLISHABLE_KEY,
      ),
    })),
  );
} else {
  logger.warn(
    {
      clerkSecretConfigured: false,
      clerkPublishableConfigured: !!process.env.CLERK_PUBLISHABLE_KEY?.trim(),
    },
    "CLERK_SECRET_KEY unset — Clerk Express middleware skipped. Public Atlas/health work; uploads need the secret configured.",
  );
}

// Populate req.auth from the Bearer token sent by the Expo client.
// Routes use resolveUserFromRequest() to translate auth.userId → users row.

app.use("/api", router);

export default app;
