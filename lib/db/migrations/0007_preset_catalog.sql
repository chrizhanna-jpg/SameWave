-- SameWave: moderator-managed extra Topics and Feelings (active until deactivated).
-- Apply on Neon TEST (br-ancient-pine-aqwxwgt2) before relying on the tables.
-- Safe if tables already exist (IF NOT EXISTS). No seed rows — Chris adds entries.

CREATE TABLE IF NOT EXISTS catalog_topics (
  id varchar(64) PRIMARY KEY,
  label varchar(80) NOT NULL,
  description varchar(240) NOT NULL DEFAULT '',
  aliases jsonb NOT NULL DEFAULT '[]'::jsonb,
  active boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS catalog_emotions (
  id varchar(64) PRIMARY KEY,
  label varchar(80) NOT NULL,
  description varchar(240) NOT NULL DEFAULT '',
  aliases jsonb NOT NULL DEFAULT '[]'::jsonb,
  related jsonb NOT NULL DEFAULT '[]'::jsonb,
  active boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS catalog_topics_active_idx ON catalog_topics (active);
CREATE INDEX IF NOT EXISTS catalog_emotions_active_idx ON catalog_emotions (active);
