-- Points come from every finished game. Ratings stay separate and only measure rated online games.
ALTER TABLE users ADD COLUMN points INTEGER NOT NULL DEFAULT 0;

-- One row for each player in each counted game. Players without an account are known only by the
-- hash of their phone's key, until they sign in and the rows become theirs.
CREATE TABLE points (
  id TEXT PRIMARY KEY,
  owner TEXT NOT NULL,        -- 'u:' and an account id, or 'g:' and a key's hash
  opponent TEXT,              -- the same, or null for the computer
  points INTEGER NOT NULL,
  ended_at INTEGER NOT NULL,
  expires_at INTEGER          -- only for players without an account
) WITHOUT ROWID;
CREATE INDEX points_owner ON points (owner, ended_at);
CREATE INDEX points_expiry ON points (expires_at) WHERE expires_at IS NOT NULL;

-- Leaderboards now rank by points.
CREATE INDEX users_world ON users (points DESC) WHERE city_id IS NOT NULL AND points > 0;
CREATE INDEX users_country_points ON users (country, points DESC) WHERE country IS NOT NULL AND points > 0;
DROP INDEX users_country;
DROP INDEX ratings_listed;
