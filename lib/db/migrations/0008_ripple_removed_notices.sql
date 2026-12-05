-- One-time in-app notices when an owner removes an upload and pending Ripples clear.
CREATE TABLE IF NOT EXISTS ripple_removed_notices (
  id varchar PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id varchar NOT NULL,
  message text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  seen_at timestamptz
);

CREATE INDEX IF NOT EXISTS ripple_removed_notices_user_unseen_idx
  ON ripple_removed_notices (user_id)
  WHERE seen_at IS NULL;