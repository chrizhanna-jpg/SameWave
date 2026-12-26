/**
 * IP rate limits for SameWave API routes.
 * `/api/health*` and public boot config stay exempt so Render probes and
 * app startup never see 429. Trust proxy is already set in app.ts.
 */
import type { NextFunction, Request, Response } from "express";
import { rateLimit, type RateLimitRequestHandler } from "express-rate-limit";

export const RATE_LIMIT_JSON_ERROR = "too many requests";

const WINDOW_MS = 15 * 60 * 1000;

function envInt(name: string, fallback: number): number {
  const raw = process.env[name]?.trim();
  if (!raw) return fallback;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

function json429(_req: Request, res: Response): void {
  res.status(429).json({ error: RATE_LIMIT_JSON_ERROR });
}

function makeLimiter(limit: number): RateLimitRequestHandler {
  return rateLimit({
    windowMs: envInt("RATE_LIMIT_WINDOW_MS", WINDOW_MS),
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    handler: json429,
  });
}

const healthAndPublicConfig = new Set([
  "/health",
  "/healthz",
  "/api/health",
  "/api/healthz",
  "/public/app-config",
  "/api/public/app-config",
  "/public/clerk-config",
  "/api/public/clerk-config",
  "/public/backend-status",
  "/api/public/backend-status",
  "/config/matching",
  "/api/config/matching",
  "/config/daily-topic",
  "/api/config/daily-topic",
  "/config/catalog",
  "/api/config/catalog",
]);

export function isRateLimitExemptPath(path: string): boolean {
  const trimmed = path.split("?")[0] ?? path;
  return healthAndPublicConfig.has(trimmed);
}

let generalLimiter = makeLimiter(envInt("RATE_LIMIT_MAX", 2000));
let writeLimiter = makeLimiter(envInt("RATE_LIMIT_WRITE_MAX", 240));
let uploadLimiter = makeLimiter(envInt("RATE_LIMIT_UPLOAD_MAX", 40));
let reportLimiter = makeLimiter(envInt("RATE_LIMIT_REPORT_MAX", 60));
let moderationAuthLimiter = makeLimiter(envInt("RATE_LIMIT_MODERATION_MAX", 30));
// Dashboard auto-refresh is ~9 /api/admin calls every 8s (~1,012 / 15 min)
// plus thumbnails. Keep this well above that so Reported/Removed lists stay up.
let adminDashboardLimiter = makeLimiter(envInt("RATE_LIMIT_ADMIN_MAX", 2000));

export function rebuildApiRateLimitersForTests(): void {
  generalLimiter = makeLimiter(envInt("RATE_LIMIT_MAX", 2000));
  writeLimiter = makeLimiter(envInt("RATE_LIMIT_WRITE_MAX", 240));
  uploadLimiter = makeLimiter(envInt("RATE_LIMIT_UPLOAD_MAX", 40));
  reportLimiter = makeLimiter(envInt("RATE_LIMIT_REPORT_MAX", 60));
  moderationAuthLimiter = makeLimiter(envInt("RATE_LIMIT_MODERATION_MAX", 30));
  adminDashboardLimiter = makeLimiter(envInt("RATE_LIMIT_ADMIN_MAX", 2000));
}

function requestPath(req: Request): string {
  const raw = (req.originalUrl || req.url || req.path || "").split("?")[0] ?? "";
  return raw;
}

function isWriteMethod(method: string): boolean {
  return method === "POST" || method === "PUT" || method === "PATCH" || method === "DELETE";
}

function isUploadPath(path: string): boolean {
  return path === "/api/photos" || path === "/photos";
}

function isReportPath(path: string): boolean {
  return /\/(?:api\/)?photos\/[^/]+\/report$/.test(path);
}

function isModerationLoginPath(path: string): boolean {
  return path === "/api/moderation/login" || path === "/moderation/login";
}

function isAdminDashboardPath(path: string): boolean {
  return path.startsWith("/api/admin/") || path.startsWith("/admin/");
}

export function apiRateLimitMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const path = requestPath(req);
  if (isRateLimitExemptPath(path) || isRateLimitExemptPath(req.path)) {
    next();
    return;
  }

  const run = (limiter: RateLimitRequestHandler, then: () => void) => {
    limiter(req, res, (err?: unknown) => {
      if (err) {
        next(err);
        return;
      }
      if (res.headersSent) return;
      then();
    });
  };

  run(generalLimiter, () => {
    if (isUploadPath(path)) {
      run(uploadLimiter, () => next());
      return;
    }
    if (isReportPath(path)) {
      run(reportLimiter, () => next());
      return;
    }
    if (isModerationLoginPath(path) || path.includes("/moderation/login")) {
      run(moderationAuthLimiter, () => next());
      return;
    }
    if (isAdminDashboardPath(path)) {
      run(adminDashboardLimiter, () => next());
      return;
    }
    if (isWriteMethod(req.method)) {
      run(writeLimiter, () => next());
      return;
    }
    next();
  });
}
