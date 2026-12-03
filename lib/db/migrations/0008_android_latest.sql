-- SameWave: moderator Android latest-version override (in-app update banner)
-- Apply on Neon TEST (br-ancient-pine-aqwxwgt2) before relying on the table.
-- Do NOT apply to production from this closed-test stream.
-- Safe if the table already exists (IF NOT EXISTS).
--
-- Singleton row id='default'. version_code NULL = use env/file fallback
-- (android-latest.json / ANDROID_LATEST_VERSION_CODE). Build 57 still reads
-- GET /api/public/app-config and is unaffected by this table existing.

CREATE TABLE IF NOT EXISTS android_latest (
  id varchar PRIMARY KEY DEFAULT 'default',
  version_code integer,
  version_name varchar(32),
  update_message text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO android_latest (id, version_code, version_name, update_message, updated_at)
VALUES ('default', NULL, NULL, NULL, now())
ON CONFLICT (id) DO NOTHING;
