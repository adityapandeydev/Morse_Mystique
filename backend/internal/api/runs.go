package api

import (
	"bytes"
	"net/http"
	"regexp"
	"strconv"
	"time"

	"github.com/adityapandeydev/Morse_Mystique/backend/internal/game"
	"github.com/adityapandeydev/Morse_Mystique/backend/internal/morse"
	"github.com/adityapandeydev/Morse_Mystique/backend/internal/store"
)

const leaderboardSize = 50

type levelView struct {
	ID               string `json:"id"`
	WPM              int    `json:"wpm"`
	LimitSeconds     int    `json:"limitSeconds"`
	Signals          int    `json:"signals"`
	MistakePenaltyMs int64  `json:"mistakePenaltyMs"`
}

type signalState string

const (
	signalSolved signalState = "solved"
	signalOpen   signalState = "open"
	signalLocked signalState = "locked"
	signalMissed signalState = "missed" // the run ended first
)

type signalView struct {
	State signalState `json:"state"`
	// Answer is only sent for solved signals and after the run.
	Answer string `json:"answer,omitempty"`
	// SplitMs is the time spent on a solved signal.
	SplitMs int64 `json:"splitMs,omitempty"`
}

type runView struct {
	ID        string       `json:"id"`
	Level     string       `json:"level"`
	Status    game.Status  `json:"status"`
	Signals   []signalView `json:"signals"`
	Mistakes  int          `json:"mistakes"`
	StartedAt time.Time    `json:"startedAt"`
	Deadline  time.Time    `json:"deadline"`
	EndedAt   *time.Time   `json:"endedAt"`
	ElapsedMs int64        `json:"elapsedMs"`
	// ServerTime lets the browser show the countdown even if its clock is off.
	ServerTime time.Time `json:"serverTime"`
}

func (s *Server) viewRun(r *game.Run) *runView {
	v := &runView{
		ID: r.ID, Level: r.Level, Status: r.Status, Mistakes: r.Mistakes,
		StartedAt: r.StartedAt.UTC(), Deadline: r.Deadline.UTC(), EndedAt: r.EndedAt,
		ElapsedMs: r.Elapsed().Milliseconds(), ServerTime: s.now(),
		Signals: make([]signalView, len(r.Answers)),
	}
	previous := r.StartedAt
	for i, answer := range r.Answers {
		switch {
		case i < len(r.SolvedAt):
			v.Signals[i] = signalView{signalSolved, answer, r.SolvedAt[i].Sub(previous).Milliseconds()}
			previous = r.SolvedAt[i]
		case r.Status != game.Active:
			v.Signals[i] = signalView{State: signalMissed, Answer: answer}
		case i == len(r.SolvedAt):
			v.Signals[i] = signalView{State: signalOpen}
		default:
			v.Signals[i] = signalView{State: signalLocked}
		}
	}
	return v
}

func (s *Server) levels(w http.ResponseWriter, r *http.Request) {
	out := make([]levelView, len(game.Levels))
	for i, l := range game.Levels {
		out[i] = levelView{l.ID, l.WPM, int(l.Limit.Seconds()), game.SignalCount, game.MistakePenalty.Milliseconds()}
	}
	writeJSON(w, http.StatusOK, out)
}

type scoreView struct {
	Callsign  string    `json:"callsign"`
	Decoded   int       `json:"decoded"`
	ElapsedMs int64     `json:"elapsedMs"`
	EndedAt   time.Time `json:"endedAt"`
}

func (s *Server) leaderboard(w http.ResponseWriter, r *http.Request) {
	level, ok := game.LevelByID(r.PathValue("level"))
	if !ok {
		s.fail(w, r, store.ErrNotFound)
		return
	}
	scores, err := s.store.Leaderboard(r.Context(), level.ID, leaderboardSize)
	if err != nil {
		s.fail(w, r, err)
		return
	}
	out := make([]scoreView, len(scores))
	for i, score := range scores {
		out[i] = scoreView{score.Callsign, score.Decoded, score.Elapsed.Milliseconds(), score.EndedAt.UTC()}
	}
	writeJSON(w, http.StatusOK, out)
}

func (s *Server) startRun(w http.ResponseWriter, r *http.Request, p store.Player) {
	var body struct {
		Level string `json:"level"`
	}
	if err := readJSON(w, r, &body); err != nil {
		s.fail(w, r, err)
		return
	}
	level, ok := game.LevelByID(body.Level)
	if !ok {
		s.fail(w, r, badInput("bad_level"))
		return
	}
	run := game.NewRun(p.ID, level, s.now())
	if err := s.store.StartRun(r.Context(), run); err != nil {
		s.fail(w, r, err)
		return
	}
	writeJSON(w, http.StatusCreated, s.viewRun(run))
}

func (s *Server) getRun(w http.ResponseWriter, r *http.Request, p store.Player) {
	if run, ok := s.updateRun(w, r, p, func(*game.Run, time.Time) error { return nil }); ok {
		writeJSON(w, http.StatusOK, s.viewRun(run))
	}
}

func (s *Server) answer(w http.ResponseWriter, r *http.Request, p store.Player) {
	if !s.answerLimit.allow(strconv.FormatInt(p.ID, 10)) {
		s.fail(w, r, errTooMany)
		return
	}
	var body struct {
		Signal int    `json:"signal"`
		Text   string `json:"text"`
	}
	if err := readJSON(w, r, &body); err != nil {
		s.fail(w, r, err)
		return
	}
	var correct bool
	run, ok := s.updateRun(w, r, p, func(run *game.Run, now time.Time) (err error) {
		correct, err = run.Answer(body.Signal, body.Text, now)
		return err
	})
	if ok {
		writeJSON(w, http.StatusOK, struct {
			Correct bool     `json:"correct"`
			Run     *runView `json:"run"`
		}{correct, s.viewRun(run)})
	}
}

func (s *Server) stopRun(w http.ResponseWriter, r *http.Request, p store.Player) {
	if run, ok := s.updateRun(w, r, p, (*game.Run).Stop); ok {
		writeJSON(w, http.StatusOK, s.viewRun(run))
	}
}

func (s *Server) audio(w http.ResponseWriter, r *http.Request, p store.Player) {
	signal, err := strconv.Atoi(r.PathValue("signal"))
	if err != nil || signal < 1 || signal > game.SignalCount {
		s.fail(w, r, store.ErrNotFound)
		return
	}
	run, ok := s.updateRun(w, r, p, func(run *game.Run, _ time.Time) error {
		if !run.Audible(signal) {
			return game.ErrSignalNotOpen
		}
		return nil
	})
	if !ok {
		return
	}
	level, ok := game.LevelByID(run.Level)
	if !ok { // the level was retired after this run
		s.fail(w, r, store.ErrNotFound)
		return
	}
	w.Header().Set("Content-Type", "audio/wav")
	w.Header().Set("Cache-Control", "private, max-age=3600") // a signal never changes
	// ServeContent answers range requests, which Safari needs to play audio.
	http.ServeContent(w, r, "", time.Time{}, bytes.NewReader(morse.WAV(run.Answers[signal-1], level.WPM)))
}

var uuidPattern = regexp.MustCompile(`^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$`)

// updateRun applies change to the run named in the path. It reports false once
// it has written an error response.
func (s *Server) updateRun(w http.ResponseWriter, r *http.Request, p store.Player, change func(*game.Run, time.Time) error) (*game.Run, bool) {
	id := r.PathValue("id")
	if !uuidPattern.MatchString(id) {
		s.fail(w, r, store.ErrNotFound)
		return nil, false
	}
	now := s.now()
	run, err := s.store.UpdateRun(r.Context(), p.ID, id, now, func(run *game.Run) error { return change(run, now) })
	if err != nil {
		s.fail(w, r, err)
		return nil, false
	}
	return run, true
}
