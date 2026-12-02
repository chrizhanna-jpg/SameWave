import { sql } from "drizzle-orm";
import {
  bigint,
  date,
  jsonb,
  pgTable,
  timestamp,
} from "drizzle-orm/pg-core";

/**
 * Compact aggregate: photos returned to Match clients per UTC day.
 * Counts photos sent in API responses — not confirmed views.
 */
export const matchPresentationDailyTable = pgTable("match_presentation_daily", {
  day: date("day").primaryKey(),
  photosSent: bigint("photos_sent", { mode: "number" }).notNull().default(0),
  requests: bigint("requests", { mode: "number" }).notNull().default(0),
  byEmotion: jsonb("by_emotion")
    .$type<Record<string, number>>()
    .notNull()
    .default(sql`'{}'::jsonb`),
  byTopic: jsonb("by_topic")
    .$type<Record<string, number>>()
    .notNull()
    .default(sql`'{}'::jsonb`),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .default(sql`now()`),
});

export type MatchPresentationDaily =
  typeof matchPresentationDailyTable.$inferSelect;
