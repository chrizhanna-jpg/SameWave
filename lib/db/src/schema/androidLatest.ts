import { sql } from "drizzle-orm";
import { integer, pgTable, text, timestamp, varchar } from "drizzle-orm/pg-core";

/**
 * Singleton Android latest-version override (id = 'default').
 * version_code NULL → clients use env/file fallback from androidLatest.ts.
 */
export const androidLatestTable = pgTable("android_latest", {
  id: varchar("id").primaryKey().default("default"),
  versionCode: integer("version_code"),
  versionName: varchar("version_name", { length: 32 }),
  updateMessage: text("update_message"),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .default(sql`now()`),
});

export type AndroidLatestRow = typeof androidLatestTable.$inferSelect;
