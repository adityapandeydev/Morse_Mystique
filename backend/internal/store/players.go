package store

import (
	"context"
	"crypto/sha256"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
)

var ErrCallsignTaken = errors.New("callsign taken")

type Player struct {
	ID           int64
	Callsign     string
	PasswordHash []byte
}

func (s *Store) CreatePlayer(ctx context.Context, callsign string, passwordHash []byte) (Player, error) {
	p := Player{Callsign: callsign, PasswordHash: passwordHash}
	err := s.pool.QueryRow(ctx,
		`INSERT INTO players (callsign, password_hash) VALUES ($1, $2) RETURNING id`,
		callsign, passwordHash).Scan(&p.ID)
	if isUniqueViolation(err) {
		return Player{}, ErrCallsignTaken
	}
	return p, err
}

func (s *Store) PlayerByCallsign(ctx context.Context, callsign string) (Player, error) {
	return s.player(ctx, `SELECT id, callsign, password_hash FROM players WHERE lower(callsign) = lower($1)`, callsign)
}

// DeletePlayer also removes the player's sessions and runs.
func (s *Store) DeletePlayer(ctx context.Context, callsign string) error {
	tag, err := s.pool.Exec(ctx, `DELETE FROM players WHERE lower(callsign) = lower($1)`, callsign)
	if err == nil && tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return err
}

// hashToken keeps the tokens themselves out of the database, so a leaked
// table cannot be used to sign in.
func hashToken(token string) []byte {
	sum := sha256.Sum256([]byte(token))
	return sum[:]
}

func (s *Store) CreateSession(ctx context.Context, token string, playerID int64, expires time.Time) error {
	_, err := s.pool.Exec(ctx, `INSERT INTO sessions VALUES ($1, $2, $3)`, hashToken(token), playerID, expires)
	return err
}

func (s *Store) PlayerBySession(ctx context.Context, token string, now time.Time) (Player, error) {
	return s.player(ctx, `SELECT p.id, p.callsign, p.password_hash FROM players p
		JOIN sessions s ON s.player_id = p.id WHERE s.token_hash = $1 AND s.expires_at > $2`, hashToken(token), now)
}

func (s *Store) DeleteSession(ctx context.Context, token string) error {
	_, err := s.pool.Exec(ctx, `DELETE FROM sessions WHERE token_hash = $1`, hashToken(token))
	return err
}

func (s *Store) player(ctx context.Context, sql string, args ...any) (Player, error) {
	var p Player
	err := s.pool.QueryRow(ctx, sql, args...).Scan(&p.ID, &p.Callsign, &p.PasswordHash)
	if errors.Is(err, pgx.ErrNoRows) {
		return Player{}, ErrNotFound
	}
	return p, err
}
