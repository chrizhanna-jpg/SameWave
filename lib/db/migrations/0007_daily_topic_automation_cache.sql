-- Optional cache of automated Daily topic/feeling picks per UTC day.
CREATE TABLE IF NOT EXISTS daily_topic_automation_cache (
  day date PRIMARY KEY,
  topic_id varchar(64),
  feeling_id text,
  updated_at timestamptz NOT NULL DEFAULT now()
);