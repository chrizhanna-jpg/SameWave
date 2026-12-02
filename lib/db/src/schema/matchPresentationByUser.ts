import {
  bigint,
  date,
  pgTable,
  primaryKey,
  timestamp,
  varchar,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { usersTable } from "./users";

/**
 * Per-viewer Match presentation: photos returned by /photos/candidates
 * to that user per UTC day (API deliveries, not confirmed views).
 * One row per (day, viewer) — tiny upsert storage.
 */
export const matchPresentationByUserTable = pgTable(
  "match_presentation_by_user",
  {
    day: date("day").notNull(),
    viewerUserId: varchar("viewer_user_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    photosSent: bigint("photos_sent", { mode: "number" }).notNull().default(0),
    requests: bigint("requests", { mode: "number" }).notNull().default(0),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .default(sql`now()`),
  },
  (t) => ({
    pk: primaryKey({ columns: [t.day, t.viewerUserId] }),
  }),
);

export type MatchPresentationByUser =
  typeof matchPresentationByUserTable.$inferSelect;
