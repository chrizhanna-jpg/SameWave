import { sql } from "drizzle-orm";
import { boolean, integer, jsonb, pgTable, timestamp, varchar } from "drizzle-orm/pg-core";

/** Full Feelings catalog — seeded from emotions.ts; editable in moderation dashboard. */
export const catalogFeelingsTable = pgTable("catalog_feelings", {
  id: varchar("id", { length: 64 }).primaryKey(),
  label: varchar("label", { length: 80 }).notNull(),
  aliases: jsonb("aliases").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
  musicKey: varchar("music_key", { length: 64 }).notNull().default(""),
  sortOrder: integer("sort_order").notNull().default(0),
  active: boolean("active").notNull().default(true),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .default(sql`now()`),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .default(sql`now()`),
});

export type CatalogFeeling = typeof catalogFeelingsTable.$inferSelect;