-- Offensive names reported by other players. Cleared once a name has been replaced.
CREATE TABLE name_reports (
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  name TEXT NOT NULL COLLATE NOCASE,
  reporter_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  reported_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, name, reporter_id)
) WITHOUT ROWID;
CREATE INDEX name_reports_reporter ON name_reports (reporter_id, reported_at);
