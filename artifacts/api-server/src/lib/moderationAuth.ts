/**
 * Individual moderator logins for the web moderation screen.
 *
 * Accounts come from env MODERATOR_ACCOUNTS (not a shared link):
 *   MODERATOR_ACCOUNTS=chris:scrypt:<saltB64>:<hashB64>,alex:scrypt:...
 *
 * Create a hash (do not commit the password):
 *   node artifacts/api-server/scripts/hash-moderator-password.mjs 'your-password'
 *
 * Sessions are httpOnly cookies signed with MODERATION_SESSION_SECRET.
 * Promote / leave actions append to an in-process audit ring and pino logs
 * (no production Neon writes).
 */
import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import type { Request, Response, NextFunction } from "express";
import { logger } from "./logger";

const COOKIE = "sw_moderation_session";
const MAX_AGE_MS = 1000 * 60 * 60 * 12; // 12h
const AUDIT_LIMIT = 200;

export type ModeratorAccount = { username: string; salt: Buffer; hash: Buffer };

export type ModerationAuditEntry = {
  at: string;
  username: string;
  action:
    | "promote"
    | "merge"
    | "dismiss"
    | "login"
    | "logout"
    | "matching-save"
    | "matching-reset"
    | "daily-topic-set"
    | "daily-topic-clear"
    | "catalog-topic-save"
    | "catalog-topic-deactivate"
    | "catalog-emotion-save"
    | "catalog-emotion-deactivate"
    | "report-keep"
    | "report-remove"
    | "report-restore"
    | "topic-push-send";
  label?: string;
  detail?: string;
};

type SessionPayload = { u: string; exp: number };

const auditRing: ModerationAuditEntry[] = [];

function sessionSecret(): string | null {
  const secret = process.env.MODERATION_SESSION_SECRET?.trim();
  return secret || null;
}

export function parseModeratorAccounts(
  raw = process.env.MODERATOR_ACCOUNTS ?? "",
): ModeratorAccount[] {
  const out: ModeratorAccount[] = [];
  for (const part of raw.split(",")) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const colon = trimmed.indexOf(":");
    if (colon <= 0) continue;
    const username = trimmed.slice(0, colon).trim().toLowerCase();
    const rest = trimmed.slice(colon + 1).trim();
    const m = /^scrypt:([^:]+):(.+)$/.exec(rest);
    if (!username || !m) continue;
    try {
      out.push({
        username,
        salt: Buffer.from(m[1], "base64url"),
        hash: Buffer.from(m[2], "base64url"),
      });
    } catch {
      /* skip malformed */
    }
  }
  return out;
}

export function hashModeratorPassword(password: string, salt = randomBytes(16)): string {
  const hash = scryptSync(password, salt, 32);
  return `scrypt:${salt.toString("base64url")}:${hash.toString("base64url")}`;
}

export function verifyModeratorPassword(
  username: string,
  password: string,
): ModeratorAccount | null {
  const want = username.trim().toLowerCase();
  const account = parseModeratorAccounts().find((a) => a.username === want);
  if (!account || !password) return null;
  const next = scryptSync(password, account.salt, account.hash.length);
  if (next.length !== account.hash.length || !timingSafeEqual(next, account.hash)) {
    return null;
  }
  return account;
}

function b64url(buf: Buffer): string {
  return buf.toString("base64url");
}

function sign(payload: string, secret: string): string {
  return b64url(createHash("sha256").update(`${payload}.${secret}`).digest());
}

export function createModeratorSessionToken(username: string): string | null {
  const secret = sessionSecret();
  if (!secret) return null;
  const payload: SessionPayload = {
    u: username.toLowerCase(),
    exp: Date.now() + MAX_AGE_MS,
  };
  const body = b64url(Buffer.from(JSON.stringify(payload), "utf8"));
  return `${body}.${sign(body, secret)}`;
}

export function readModeratorSession(req: Request): { username: string } | null {
  const secret = sessionSecret();
  if (!secret) return null;
  const raw = req.cookies?.[COOKIE];
  if (typeof raw !== "string" || !raw.includes(".")) return null;
  const [body, sig] = raw.split(".");
  if (!body || !sig || sign(body, secret) !== sig) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as SessionPayload;
    if (!payload?.u || typeof payload.exp !== "number" || payload.exp < Date.now()) {
      return null;
    }
    const known = parseModeratorAccounts().some((a) => a.username === payload.u);
    if (!known) return null;
    return { username: payload.u };
  } catch {
    return null;
  }
}

export function setModeratorSessionCookie(res: Response, token: string): void {
  res.cookie(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: MAX_AGE_MS,
    path: "/",
  });
}

export function clearModeratorSessionCookie(res: Response): void {
  res.clearCookie(COOKIE, { path: "/" });
}

export function recordModerationAudit(entry: Omit<ModerationAuditEntry, "at"> & { at?: string }): void {
  const full: ModerationAuditEntry = {
    at: entry.at ?? new Date().toISOString(),
    username: entry.username,
    action: entry.action,
    ...(entry.label ? { label: entry.label } : {}),
    ...(entry.detail ? { detail: entry.detail } : {}),
  };
  auditRing.unshift(full);
  if (auditRing.length > AUDIT_LIMIT) auditRing.length = AUDIT_LIMIT;
  logger.info({ moderationAudit: full }, "moderation audit");
}

export function listModerationAudit(limit = 50): ModerationAuditEntry[] {
  return auditRing.slice(0, Math.max(1, Math.min(limit, AUDIT_LIMIT)));
}

export function moderationAuthConfigured(): boolean {
  return Boolean(sessionSecret() && parseModeratorAccounts().length > 0);
}

/** Express guard — requires an individual moderator session cookie. */
export function requireModeratorSession(
  req: Request,
  res: Response,
  next?: NextFunction,
): boolean {
  const session = readModeratorSession(req);
  if (!session) {
    res.status(401).json({ error: "authentication required" });
    return false;
  }
  (req as Request & { moderatorUsername?: string }).moderatorUsername = session.username;
  if (next) next();
  return true;
}

export function moderatorUsernameFromRequest(req: Request): string | null {
  return (
    (req as Request & { moderatorUsername?: string }).moderatorUsername ??
    readModeratorSession(req)?.username ??
    null
  );
}

export { COOKIE as MODERATION_COOKIE_NAME };
