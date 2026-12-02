import { sql } from "drizzle-orm";
import { boolean, jsonb, pgTable, timestamp, varchar } from "drizzle-orm/pg-core";

/**
 * Extra Topics layered on top of artifacts/same-same/data/topics.ts.
 * Built-in ids are never stored here; clients always keep built-ins.
 */
export const catalogTopicsTable = pgTable("catalog_topics", {
  id: varchar("id", { length: 64 }).primaryKey(),
  label: varchar("label", { length: 80 }).notNull(),
  description: varchar("description", { length: 240 }).notNull().default(""),
  aliases: jsonb("aliases").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
  active: boolean("active").notNull().default(true),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .default(sql`now()`),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .default(sql`now()`),
});

export type CatalogTopic = typeof catalogTopicsTable.$inferSelect;
