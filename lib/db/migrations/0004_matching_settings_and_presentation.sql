-- SameWave: Match ranking settings + presentation aggregates
-- Apply on Neon with / before the server deploy that uses these tables.
-- Safe if tables already exist (IF NOT EXISTS).
--
-- matching_settings: singleton row id='default' (dashboard writes).
-- match_presentation_daily: UTC-day counters for photos returned to Match
-- (API responses), not confirmed views.

CREATE TABLE IF NOT EXISTS matching_settings (
  id varchar PRIMARY KEY DEFAULT 'default',
  show_all boolean NOT NULL DEFAULT true,
  weight_emotion double precision NOT NULL DEFAULT 70,
  weight_topic double precision NOT NULL DEFAULT 45,
  weight_same_day_topic double precision NOT NULL DEFAULT 220,
  related_emotion_factor double precision NOT NULL DEFAULT 0.45,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS match_presentation_daily (
  day date PRIMARY KEY,
  photos_sent bigint NOT NULL DEFAULT 0,
  requests bigint NOT NULL DEFAULT 0,
  by_emotion jsonb NOT NULL DEFAULT '{}'::jsonb,
  by_topic jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);
