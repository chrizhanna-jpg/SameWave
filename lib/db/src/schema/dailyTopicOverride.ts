import { sql } from "drizzle-orm";
import { pgTable, timestamp, varchar } from "drizzle-orm/pg-core";

/**
 * Singleton Daily topic override (id = 'default').
 * topic_id NULL → clients use the UTC rotation from data/topics.ts.
 */
export const dailyTopicOverrideTable = pgTable("daily_topic_override", {
  id: varchar("id").primaryKey().default("default"),
  topicId: varchar("topic_id", { length: 64 }),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .default(sql`now()`),
});

export type DailyTopicOverride = typeof dailyTopicOverrideTable.$inferSelect;
