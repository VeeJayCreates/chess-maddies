CREATE TABLE cities (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  search TEXT COLLATE "C" NOT NULL,   -- lower case, without accents; compared by its bytes
  country TEXT NOT NULL,      -- ISO 3166 code
  lat DOUBLE PRECISION NOT NULL,
  lon DOUBLE PRECISION NOT NULL,
  population INTEGER NOT NULL,
  tile INTEGER NOT NULL       -- one-degree square, about 110 km across
);
CREATE INDEX cities_search ON cities (search);
CREATE INDEX cities_tile ON cities (tile);

-- A player's location is only ever a city they chose, and only while they are on the leaderboard.
CREATE TABLE users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL,
  avatar TEXT NOT NULL,
  email TEXT UNIQUE,
  google_sub TEXT UNIQUE,
  city_id INTEGER REFERENCES cities (id),
  tile INTEGER,
  country TEXT,
  created_at BIGINT NOT NULL
);
CREATE UNIQUE INDEX users_username ON users (lower(username));
CREATE INDEX users_tile ON users (tile) WHERE tile IS NOT NULL;
CREATE INDEX users_country ON users (country) WHERE country IS NOT NULL;

-- Tokens and codes are stored as hashes.
CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  expires_at BIGINT NOT NULL
);
CREATE INDEX sessions_user ON sessions (user_id);

CREATE TABLE login_codes (
  email TEXT PRIMARY KEY,
  code_hash TEXT NOT NULL,
  attempts INTEGER NOT NULL,
  sent_at BIGINT NOT NULL,
  sent_count INTEGER NOT NULL,     -- since window_start
  window_start BIGINT NOT NULL,
  expires_at BIGINT NOT NULL
);

-- Google sign-in in progress: first a 'state', then a one-time 'ticket' for the app.
CREATE TABLE sign_ins (
  secret_hash TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('state', 'ticket')),
  challenge TEXT NOT NULL,
  return_to TEXT,
  user_id TEXT REFERENCES users (id) ON DELETE CASCADE,
  expires_at BIGINT NOT NULL
);

CREATE TABLE ratings (
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  mode TEXT NOT NULL,
  rating INTEGER NOT NULL,
  games INTEGER NOT NULL DEFAULT 0,
  wins INTEGER NOT NULL DEFAULT 0,
  losses INTEGER NOT NULL DEFAULT 0,
  draws INTEGER NOT NULL DEFAULT 0,
  opponents INTEGER NOT NULL DEFAULT 0,   -- different people played in rated games
  PRIMARY KEY (user_id, mode)
);
CREATE INDEX ratings_listed ON ratings (mode, rating DESC) WHERE games >= 5 AND opponents >= 2;

-- Rating history is the before and after of each rated game.
CREATE TABLE games (
  id TEXT PRIMARY KEY,
  mode TEXT NOT NULL,
  white_id TEXT REFERENCES users (id) ON DELETE SET NULL,
  black_id TEXT REFERENCES users (id) ON DELETE SET NULL,
  winner TEXT CHECK (winner IN ('w', 'b')),
  reason TEXT NOT NULL,
  moves TEXT NOT NULL,
  ply INTEGER NOT NULL,
  rated BOOLEAN NOT NULL,
  white_before INTEGER, white_after INTEGER,
  black_before INTEGER, black_after INTEGER,
  ended_at BIGINT NOT NULL
);
CREATE INDEX games_white ON games (white_id, ended_at);
CREATE INDEX games_black ON games (black_id, ended_at);

-- Games being played online. The server keeps them in memory while anyone is connected and saves
-- every change here, so a restart loses nothing.
CREATE TABLE rooms (
  code TEXT PRIMARY KEY,
  data JSONB NOT NULL,
  owner TEXT NOT NULL,             -- the running server that last loaded it; only that one may save
  expires_at BIGINT NOT NULL
);
CREATE INDEX rooms_expiry ON rooms (expires_at);
CREATE INDEX sessions_expiry ON sessions (expires_at);
