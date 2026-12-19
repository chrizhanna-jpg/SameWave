import rateLimit from "express-rate-limit";
import type { Request } from "express";

/** Health, public config, and Clerk proxy must stay reachable under load. */
export function skipGeneralApiRateLimit(req: Request): boolean {
  const path = req.path.replace(/\/+$/, "") || "/";
  if (path === "/" || path === "/health" || path === "/healthz") return true;
  if (path === "/api/health" || path === "/api/healthz") return true;
  if (path.startsWith("/api/public/")) return true;
  if (path.startsWith("/api/config/")) return true;
  if (path.startsWith("/api/legal")) return true;
  if (path === "/privacy" || path === "/terms" || path === "/csae") return true;
  if (
    path.startsWith("/data-deletion") ||
    path.startsWith("/account-deletion") ||
    path.startsWith("/delete-account-data")
  ) {
    return true;
  }
  if (path.startsWith("/moderation") && req.method === "GET") return true;
  if (path === "/api/moderation" && req.method === "GET") return true;
  return false;
}

/** Standard limiter for /api traffic. Keys off client IP (needs trust proxy on Render). */
export const generalApiRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 600,
  standardHeaders: true,
  legacyHeaders: false,
  skip: skipGeneralApiRateLimit,
  message: { error: "too many requests — try again shortly" },
});

export const moderationLoginRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 8,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "too many login attempts — try again later" },
});

export const photoUploadRateLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 45,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "too many photo uploads from this network — try again later" },
});

export const voteRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 180,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "too many votes — slow down" },
});

export const echoWriteRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "too many echo actions — slow down" },
});

export const pushTokenRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "too many push token updates — try again later" },
});