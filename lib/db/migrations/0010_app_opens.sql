-- App-open tracking for moderation "Active users" (session rows, cooldown on insert).
-- Safe on every apply (IF NOT EXISTS). Boots also run ensureAppOpensSchema.

CREATE TABLE IF NOT EXISTS app_opens (
  id varchar PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id varchar NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  opened_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS app_opens_user_opened_at_idx ON app_opens (user_id, opened_at DESC);
CREATE INDEX IF NOT EXISTS app_opens_opened_at_idx ON app_opens (opened_at);