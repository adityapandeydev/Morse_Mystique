CREATE TABLE players (
    id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    callsign      text NOT NULL,
    password_hash bytea NOT NULL,
    created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX players_callsign ON players (lower(callsign));

CREATE TABLE sessions (
    token_hash bytea PRIMARY KEY,
    player_id  bigint NOT NULL REFERENCES players ON DELETE CASCADE,
    expires_at timestamptz NOT NULL
);
CREATE INDEX sessions_player ON sessions (player_id);

-- The constraints repeat the state rules of game.Run, so that no code path can
-- store a run that is half finished.
CREATE TABLE runs (
    id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    player_id  bigint NOT NULL REFERENCES players ON DELETE CASCADE,
    level      text NOT NULL,
    status     text NOT NULL CHECK (status IN ('active', 'completed', 'stopped', 'expired')),
    answers    text[] NOT NULL,
    solved_at  timestamptz[] NOT NULL,
    mistakes   int NOT NULL CHECK (mistakes >= 0),
    started_at timestamptz NOT NULL,
    deadline   timestamptz NOT NULL,
    ended_at   timestamptz,
    elapsed_ms bigint,
    CHECK (cardinality(solved_at) <= cardinality(answers)),
    CHECK ((status = 'completed') = (cardinality(solved_at) = cardinality(answers))),
    CHECK ((status = 'active') = (ended_at IS NULL)),
    CHECK ((status = 'active') = (elapsed_ms IS NULL))
);
CREATE UNIQUE INDEX runs_one_active ON runs (player_id) WHERE status = 'active';
CREATE INDEX runs_overdue ON runs (deadline) WHERE status = 'active';
CREATE INDEX runs_best ON runs (level, player_id, cardinality(solved_at) DESC, elapsed_ms) WHERE status <> 'active';
