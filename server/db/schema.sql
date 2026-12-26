CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  name          TEXT NOT NULL,
  password_hash TEXT,                       -- NULL for guests
  points        INTEGER NOT NULL DEFAULT 0,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS users_name_key ON users (lower(name));
CREATE INDEX IF NOT EXISTS users_points_idx ON users (points DESC);

-- One row per match id. "state" is the full scorecard, so a restart resumes mid-over.
CREATE TABLE IF NOT EXISTS matches (
  id         TEXT PRIMARY KEY,
  state      JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- seq is the ball's position in the match feed: 1, 2, 3... with no gaps.
-- The primary key makes it impossible to store the same ball number twice.
CREATE TABLE IF NOT EXISTS balls (
  match_id TEXT NOT NULL REFERENCES matches(id),
  seq      INTEGER NOT NULL,
  game_no  INTEGER NOT NULL,
  data     JSONB NOT NULL,
  PRIMARY KEY (match_id, seq)
);

-- One guess per fan per over, enforced by the UNIQUE constraint.
CREATE TABLE IF NOT EXISTS predictions (
  id         SERIAL PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id),
  match_id   TEXT NOT NULL,
  game_no    INTEGER NOT NULL,
  innings    INTEGER NOT NULL,
  over_no    INTEGER NOT NULL,
  band       TEXT NOT NULL,
  status     TEXT NOT NULL DEFAULT 'pending',  -- pending | won | lost | void
  points     INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, match_id, game_no, innings, over_no)
);
CREATE INDEX IF NOT EXISTS predictions_over_idx ON predictions (match_id, game_no, innings, over_no);

CREATE TABLE IF NOT EXISTS chat_messages (
  id         SERIAL PRIMARY KEY,
  match_id   TEXT NOT NULL,
  user_id    INTEGER NOT NULL REFERENCES users(id),
  text       TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS chat_match_idx ON chat_messages (match_id, id DESC);
