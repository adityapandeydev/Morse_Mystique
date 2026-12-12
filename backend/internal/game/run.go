// Package game holds the rules of a run. It knows nothing about HTTP or SQL.
package game

import (
	"errors"
	"strings"
	"time"
)

const (
	SignalCount = 5
	// MistakePenalty is added to the final time for every wrong answer. It is
	// what makes guessing a losing strategy.
	MistakePenalty = 10 * time.Second
)

// Status is the state of a run:
//
//	Active ──┬─▶ Completed  every signal decoded
//	         ├─▶ Stopped    the player finished early
//	         └─▶ Expired    the deadline passed
//
// The last three are final. Run.end is the only code that changes a status.
type Status string

const (
	Active    Status = "active"
	Completed Status = "completed"
	Stopped   Status = "stopped"
	Expired   Status = "expired"
)

var (
	ErrRunOver       = errors.New("the run has ended")
	ErrSignalNotOpen = errors.New("that signal is not open")
)

// Run is one attempt at a level. The open signal is always the one after the
// last solved, so SolvedAt doubles as the progress of the run.
type Run struct {
	ID        string
	PlayerID  int64
	Level     string
	Status    Status
	Answers   []string
	SolvedAt  []time.Time
	Mistakes  int
	StartedAt time.Time
	Deadline  time.Time
	EndedAt   *time.Time // nil while Active
}

func NewRun(playerID int64, level Level, now time.Time) *Run {
	return &Run{
		PlayerID:  playerID,
		Level:     level.ID,
		Status:    Active,
		Answers:   level.answers(),
		SolvedAt:  []time.Time{},
		StartedAt: now,
		Deadline:  now.Add(level.Limit),
	}
}

// Settle expires a run whose deadline has passed. Call it before reading or
// changing a stored run, because time moves on without writing to the database.
// It reports whether the run changed.
func (r *Run) Settle(now time.Time) bool {
	if r.Status != Active || now.Before(r.Deadline) {
		return false
	}
	r.end(Expired, r.Deadline)
	return true
}

// Answer checks text against the given signal, counted from 1. Naming the
// signal keeps a repeated request from being charged to the next one.
func (r *Run) Answer(signal int, text string, now time.Time) (correct bool, err error) {
	if r.Status != Active {
		return false, ErrRunOver
	}
	if signal != len(r.SolvedAt)+1 {
		return false, ErrSignalNotOpen
	}
	if normalize(text) != normalize(r.Answers[signal-1]) {
		r.Mistakes++
		return false, nil
	}
	r.SolvedAt = append(r.SolvedAt, now)
	if len(r.SolvedAt) == len(r.Answers) {
		r.end(Completed, now)
	}
	return true, nil
}

// Stop ends the run early and keeps what was decoded.
func (r *Run) Stop(now time.Time) error {
	if r.Status != Active {
		return ErrRunOver
	}
	r.end(Stopped, now)
	return nil
}

func (r *Run) end(status Status, at time.Time) {
	r.Status = status
	r.EndedAt = &at
}

// Audible reports whether the player may listen to a signal, counted from 1.
// Every signal opens up once the run is over.
func (r *Run) Audible(signal int) bool {
	if signal < 1 || signal > len(r.Answers) {
		return false
	}
	return r.Status != Active || signal <= len(r.SolvedAt)+1
}

// Elapsed is the final time including penalties, or 0 while the run is active.
func (r *Run) Elapsed() time.Duration {
	if r.EndedAt == nil {
		return 0
	}
	return r.EndedAt.Sub(r.StartedAt) + time.Duration(r.Mistakes)*MistakePenalty
}

// normalize ignores case and spacing: hearing the characters is the test.
func normalize(s string) string {
	return strings.ToUpper(strings.Join(strings.Fields(s), ""))
}
