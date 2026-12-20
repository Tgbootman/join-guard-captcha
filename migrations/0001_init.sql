-- Join Guard schema. Run this against your own D1 database
-- (the Worker also creates these tables automatically on first request,
-- so running this file is optional but recommended for clarity).
-- Timestamps are Unix milliseconds. No group message text is stored.

CREATE TABLE IF NOT EXISTS processed_updates (
  update_id INTEGER PRIMARY KEY,
  received_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS group_configs (
  chat_id TEXT PRIMARY KEY,
  title TEXT,
  enabled INTEGER NOT NULL DEFAULT 1,
  language TEXT NOT NULL DEFAULT 'zh',
  question_type TEXT NOT NULL DEFAULT 'math',
  strict INTEGER NOT NULL DEFAULT 0,
  custom_question TEXT,
  custom_answer TEXT,
  custom_wrong_json TEXT NOT NULL DEFAULT '[]',
  bot_status TEXT NOT NULL DEFAULT 'member',
  can_restrict INTEGER NOT NULL DEFAULT 0,
  can_delete INTEGER NOT NULL DEFAULT 0,
  can_invite INTEGER NOT NULL DEFAULT 0,
  registered_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS group_admins (
  chat_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  PRIMARY KEY (chat_id, user_id)
);

CREATE TABLE IF NOT EXISTS challenges (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  chat_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  username TEXT NOT NULL DEFAULT '',
  display_name TEXT NOT NULL DEFAULT '',
  mode TEXT NOT NULL DEFAULT 'open',
  kind TEXT NOT NULL DEFAULT 'math',
  step INTEGER NOT NULL DEFAULT 1,
  total_steps INTEGER NOT NULL DEFAULT 1,
  strict INTEGER NOT NULL DEFAULT 0,
  answer TEXT NOT NULL,
  options_json TEXT NOT NULL DEFAULT '[]',
  message_chat_id TEXT,
  message_id INTEGER,
  record_id INTEGER,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  resolved_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_challenges_pending ON challenges (status, expires_at);
CREATE INDEX IF NOT EXISTS idx_challenges_chat_user ON challenges (chat_id, user_id, status);

CREATE TABLE IF NOT EXISTS records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  chat_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  username TEXT NOT NULL DEFAULT '',
  display_name TEXT NOT NULL DEFAULT '',
  result TEXT NOT NULL DEFAULT 'pending',
  mode TEXT NOT NULL DEFAULT 'open',
  created_at INTEGER NOT NULL,
  resolved_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_records_chat_result ON records (chat_id, result, id);

CREATE TABLE IF NOT EXISTS panel_states (
  user_id TEXT PRIMARY KEY,
  chat_id TEXT NOT NULL,
  step TEXT NOT NULL,
  draft_json TEXT NOT NULL DEFAULT '{}',
  updated_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS user_languages (
  user_id TEXT PRIMARY KEY,
  language TEXT NOT NULL DEFAULT 'zh',
  updated_at INTEGER NOT NULL
);
