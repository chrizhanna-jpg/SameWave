import { sql } from "drizzle-orm";
import { boolean, jsonb, pgTable, timestamp, varchar } from "drizzle-orm/pg-core";

/**
 * Extra Feelings layered on top of artifacts/same-same/data/emotions.ts.
 * Built-in ids are never stored here; clients always keep built-ins.
 */
export const catalogEmotionsTable = pgTable("catalog_emotions", {
  id: varchar("id", { length: 64 }).primaryKey(),
  label: varchar("label", { length: 80 }).notNull(),
  description: varchar("description", { length: 240 }).notNull().default(""),
  aliases: jsonb("aliases").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
  related: jsonb("related").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
  active: boolean("active").notNull().default(true),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .default(sql`now()`),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .default(sql`now()`),
});

export type CatalogEmotion = typeof catalogEmotionsTable.$inferSelect;