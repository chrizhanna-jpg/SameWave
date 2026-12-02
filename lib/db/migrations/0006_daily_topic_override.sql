-- SameWave: moderator Daily topic override (stays until cleared)
-- Apply on Neon TEST (br-ancient-pine-aqwxwgt2) before relying on the table.
-- Safe if the table already exists (IF NOT EXISTS).
--
-- Singleton row id='default'. topic_id NULL = use UTC rotation.
-- Validated against the app Topic catalog on write.

CREATE TABLE IF NOT EXISTS daily_topic_override (
  id varchar PRIMARY KEY DEFAULT 'default',
  topic_id varchar(64),
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO daily_topic_override (id, topic_id, updated_at)
VALUES ('default', NULL, now())
ON CONFLICT (id) DO NOTHING;
