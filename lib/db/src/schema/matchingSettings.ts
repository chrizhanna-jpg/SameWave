import { sql } from "drizzle-orm";
import {
  boolean,
  doublePrecision,
  pgTable,
  timestamp,
  varchar,
} from "drizzle-orm/pg-core";

/**
 * Singleton Match ranking settings (id = 'default').
 * Written by the moderator dashboard; read by GET /api/config/matching.
 */
export const matchingSettingsTable = pgTable("matching_settings", {
  id: varchar("id").primaryKey().default("default"),
  showAll: boolean("show_all").notNull().default(true),
  weightEmotion: doublePrecision("weight_emotion").notNull().default(70),
  weightTopic: doublePrecision("weight_topic").notNull().default(45),
  weightSameDayTopic: doublePrecision("weight_same_day_topic")
    .notNull()
    .default(220),
  relatedEmotionFactor: doublePrecision("related_emotion_factor")
    .notNull()
    .default(0.45),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .default(sql`now()`),
});

export type MatchingSettings = typeof matchingSettingsTable.$inferSelect;
