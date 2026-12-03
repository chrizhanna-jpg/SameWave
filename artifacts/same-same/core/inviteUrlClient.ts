/**
 * Invite link from GET /api/public/app-config (`inviteUrl`).
 * Missing / invalid → null (prompt hidden). Safe default is applied server-side.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";

import { apiOrigin } from "@/config/env";
import { inviteUrlFromAppConfig, parseInviteUrl } from "@/core/inviteFriend";

const CACHE_KEY = "samewave.inviteUrl.v1";
const FETCH_MS = 2500;

let memory: string | null | undefined;

export function peekInviteUrl(): string | null {
  return memory === undefined ? null : memory;
}

async function readCache(): Promise<string | null> {
  try {
    const raw = await AsyncStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { inviteUrl?: unknown };
    return parseInviteUrl(parsed.inviteUrl);
  } catch {
    return null;
  }
}

async function writeCache(inviteUrl: string | null): Promise<void> {
  try {
    await AsyncStorage.setItem(CACHE_KEY, JSON.stringify({ inviteUrl }));
  } catch {
    /* ignore */
  }
}

/** Fetch invite URL; never throws. */
export async function fetchInviteUrl(): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_MS);
  try {
    const response = await fetch(`${apiOrigin()}/api/public/app-config`, {
      cache: "no-store",
      signal: controller.signal,
    });
    if (!response.ok) {
      const cached = await readCache();
      memory = cached;
      return cached;
    }
    const body = (await response.json()) as unknown;
    const next = inviteUrlFromAppConfig(body);
    memory = next;
    await writeCache(next);
    return next;
  } catch {
    const cached = await readCache();
    memory = cached;
    return cached;
  } finally {
    clearTimeout(timer);
  }
}
