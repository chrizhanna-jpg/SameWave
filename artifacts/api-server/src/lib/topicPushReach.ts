import { db, pushTokensTable } from "@workspace/db";
import { eq } from "drizzle-orm";

export type AndroidPushReach = {
  tokens: string[];
  userCount: number;
};

/** Distinct Android Expo tokens and distinct user ids with at least one token. */
export async function fetchAndroidPushReach(): Promise<AndroidPushReach> {
  const rows = await db
    .select({
      expoToken: pushTokensTable.expoToken,
      userId: pushTokensTable.userId,
    })
    .from(pushTokensTable)
    .where(eq(pushTokensTable.platform, "android"));

  const tokenSet = new Set<string>();
  const userSet = new Set<string>();
  for (const row of rows) {
    if (row.expoToken) tokenSet.add(row.expoToken);
    if (row.userId) userSet.add(row.userId);
  }
  return {
    tokens: [...tokenSet],
    userCount: userSet.size,
  };
}