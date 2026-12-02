-- SameWave: per-viewer Match presentation counters
-- Apply on Neon TEST (br-ancient-pine-aqwxwgt2) before relying on the table.
-- Safe if the table already exists (IF NOT EXISTS).
--
-- Counts photos returned by GET /photos/candidates to each viewer per UTC day
-- (API deliveries — not confirmed views). One row per (day, viewer_user_id).

CREATE TABLE IF NOT EXISTS match_presentation_by_user (
  day date NOT NULL,
  viewer_user_id varchar NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  photos_sent bigint NOT NULL DEFAULT 0,
  requests bigint NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (day, viewer_user_id)
);

CREATE INDEX IF NOT EXISTS match_presentation_by_user_day_idx
  ON match_presentation_by_user (day);

CREATE INDEX IF NOT EXISTS match_presentation_by_user_viewer_idx
  ON match_presentation_by_user (viewer_user_id);
