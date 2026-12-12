package store

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/adityapandeydev/Morse_Mystique/backend/internal/game"
)

var ErrRunActive = errors.New("a run is already active")

// StartRun stores a new run. A player has at most one active run at a time.
func (s *Store) StartRun(ctx context.Context, r *game.Run) error {
	if _, err := s.ActiveRun(ctx, r.PlayerID, r.StartedAt); err == nil {
		return ErrRunActive
	} else if !errors.Is(err, ErrNotFound) {
		return err
	}
	err := s.pool.QueryRow(ctx, `
		INSERT INTO runs (player_id, level, status, answers, solved_at, mistakes, started_at, deadline)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
		r.PlayerID, r.Level, r.Status, r.Answers, r.SolvedAt, r.Mistakes, r.StartedAt, r.Deadline).Scan(&r.ID)
	if isUniqueViolation(err) { // two starts at the same moment
		return ErrRunActive
	}
	return err
}

// ActiveRun returns ErrNotFound when the player has no run in progress.
func (s *Store) ActiveRun(ctx context.Context, playerID int64, now time.Time) (*game.Run, error) {
	r, err := s.update(ctx, now, unchanged, `player_id = $1 AND status = 'active'`, playerID)
	if err == nil && r.Status != game.Active { // it expired just now
		return nil, ErrNotFound
	}
	return r, err
}

// UpdateRun applies change to one of the player's runs while holding its lock.
// If change returns an error, so does UpdateRun.
func (s *Store) UpdateRun(ctx context.Context, playerID int64, id string, now time.Time, change func(*game.Run) error) (*game.Run, error) {
	return s.update(ctx, now, change, `player_id = $1 AND id = $2`, playerID, id)
}

func unchanged(*game.Run) error { return nil }

// update is the only way a stored run changes: lock, settle, change, save.
// Whatever change did is saved even when it returns an error, because settling
// may have expired the run first.
func (s *Store) update(ctx context.Context, now time.Time, change func(*game.Run) error, where string, args ...any) (*game.Run, error) {
	var r game.Run
	var changeErr error
	err := pgx.BeginFunc(ctx, s.pool, func(tx pgx.Tx) error {
		err := tx.QueryRow(ctx, `
			SELECT id, player_id, level, status, answers, solved_at, mistakes, started_at, deadline, ended_at
			FROM runs WHERE `+where+` FOR UPDATE`, args...).
			Scan(&r.ID, &r.PlayerID, &r.Level, &r.Status, &r.Answers, &r.SolvedAt, &r.Mistakes, &r.StartedAt, &r.Deadline, &r.EndedAt)
		if err != nil {
			return err
		}
		if r.Status != game.Active {
			changeErr = change(&r) // final states refuse changes, so there is nothing to save
			return nil
		}
		r.Settle(now)
		changeErr = change(&r)

		var elapsed *int64
		if r.Status != game.Active {
			ms := r.Elapsed().Milliseconds()
			elapsed = &ms
		}
		_, err = tx.Exec(ctx, `UPDATE runs SET status = $2, solved_at = $3, mistakes = $4, ended_at = $5, elapsed_ms = $6 WHERE id = $1`,
			r.ID, r.Status, r.SolvedAt, r.Mistakes, r.EndedAt, elapsed)
		return err
	})
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return &r, changeErr
}

// Sweep settles runs whose player never came back, so that their score still
// reaches the leaderboard, and drops old sessions.
func (s *Store) Sweep(ctx context.Context, now time.Time) error {
	rows, err := s.pool.Query(ctx, `SELECT id FROM runs WHERE status = 'active' AND deadline <= $1`, now)
	if err != nil {
		return err
	}
	ids, err := pgx.CollectRows(rows, pgx.RowTo[string])
	if err != nil {
		return err
	}
	for _, id := range ids {
		if _, err := s.update(ctx, now, unchanged, `id = $1`, id); err != nil && !errors.Is(err, ErrNotFound) {
			return err
		}
	}
	_, err = s.pool.Exec(ctx, `DELETE FROM sessions WHERE expires_at <= $1`, now)
	return err
}

type Score struct {
	Callsign string
	Decoded  int
	Elapsed  time.Duration
	EndedAt  time.Time
}

// Leaderboard ranks each player's best run: most decoded, then fastest.
func (s *Store) Leaderboard(ctx context.Context, level string, limit int) ([]Score, error) {
	rows, err := s.pool.Query(ctx, `
		SELECT p.callsign, best.decoded, best.elapsed_ms, best.ended_at FROM (
			SELECT DISTINCT ON (player_id) player_id, cardinality(solved_at) AS decoded, elapsed_ms, ended_at
			FROM runs WHERE level = $1 AND status <> 'active' AND cardinality(solved_at) > 0
			ORDER BY player_id, cardinality(solved_at) DESC, elapsed_ms, ended_at
		) best JOIN players p ON p.id = best.player_id
		ORDER BY best.decoded DESC, best.elapsed_ms, best.ended_at LIMIT $2`, level, limit)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (Score, error) {
		var score Score
		var ms int64
		err := row.Scan(&score.Callsign, &score.Decoded, &ms, &score.EndedAt)
		score.Elapsed = time.Duration(ms) * time.Millisecond
		return score, err
	})
}
