#!/usr/bin/env node
/**
 * Create a MODERATOR_ACCOUNTS password hash for the web moderation screen.
 *
 * Usage:
 *   node artifacts/api-server/scripts/hash-moderator-password.mjs <username> <password>
 *
 * Then set on Render (example — use your own username/hash, never commit passwords):
 *   MODERATOR_ACCOUNTS=chris:scrypt:...
 *   MODERATION_SESSION_SECRET=<long random string>
 */
import { randomBytes, scryptSync } from "node:crypto";

const username = (process.argv[2] || "").trim().toLowerCase();
const password = process.argv[3] || "";

if (!username || !password) {
  console.error("Usage: node hash-moderator-password.mjs <username> <password>");
  process.exit(1);
}

const salt = randomBytes(16);
const hash = scryptSync(password, salt, 32);
const encoded = `scrypt:${salt.toString("base64url")}:${hash.toString("base64url")}`;
console.log(`Username: ${username}`);
console.log(`MODERATOR_ACCOUNTS entry:\n${username}:${encoded}`);
console.log("\nAlso set MODERATION_SESSION_SECRET to a long random string.");
