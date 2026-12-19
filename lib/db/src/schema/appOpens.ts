import { sql } from "drizzle-orm";
import { pgTable, varchar, timestamp, index } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";
import { usersTable } from "./users";

/** One row per app-open session (deduped server-side with a cooldown). */
export const appOpensTable = pgTable(
  "app_opens",
  {
    id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
    userId: varchar("user_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    openedAt: timestamp("opened_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    userOpenedAtIdx: index("app_opens_user_opened_at_idx").on(t.userId, t.openedAt),
    openedAtIdx: index("app_opens_opened_at_idx").on(t.openedAt),
  }),
);

export const insertAppOpenSchema = createInsertSchema(appOpensTable).omit({
  id: true,
  openedAt: true,
});
export type InsertAppOpen = z.infer<typeof insertAppOpenSchema>;
export type AppOpen = typeof appOpensTable.$inferSelect;