-- SameWave: server-side app open events (deduplicated per user with cooldown in app code).
-- Safe if the table already exists (IF NOT EXISTS).

CREATE TABLE IF NOT EXISTS app_opens (
  id varchar PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id varchar NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  opened_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS app_opens_user_opened_at_idx
  ON app_opens (user_id, opened_at);

CREATE INDEX IF NOT EXISTS app_opens_opened_at_idx
  ON app_opens (opened_at);