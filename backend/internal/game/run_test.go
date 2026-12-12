package game

import (
	"errors"
	"strings"
	"testing"
	"time"
)

var start = time.Date(2026, 1, 1, 20, 0, 0, 0, time.UTC)

func newRun(t *testing.T) *Run {
	t.Helper()
	level, ok := LevelByID("calm")
	if !ok {
		t.Fatal("level calm is missing")
	}
	return NewRun(1, level, start)
}

func TestDecodingEverySignalCompletesTheRun(t *testing.T) {
	r := newRun(t)
	for i, answer := range r.Answers {
		now := start.Add(time.Duration(i+1) * time.Minute)
		ok, err := r.Answer(i+1, " "+strings.ToLower(answer)+" ", now)
		if !ok || err != nil {
			t.Fatalf("signal %d: correct=%v err=%v", i+1, ok, err)
		}
	}
	if r.Status != Completed || r.Elapsed() != 5*time.Minute {
		t.Errorf("status=%s elapsed=%s", r.Status, r.Elapsed())
	}
}

func TestWrongAnswersCostTime(t *testing.T) {
	r := newRun(t)
	for range 3 {
		if ok, err := r.Answer(1, "nope", start); ok || err != nil {
			t.Fatalf("correct=%v err=%v", ok, err)
		}
	}
	if err := r.Stop(start.Add(time.Minute)); err != nil {
		t.Fatal(err)
	}
	if want := time.Minute + 3*MistakePenalty; r.Elapsed() != want {
		t.Errorf("elapsed %s, want %s", r.Elapsed(), want)
	}
}

func TestSignalsOpenInOrder(t *testing.T) {
	r := newRun(t)
	if _, err := r.Answer(5, r.Answers[4], start); !errors.Is(err, ErrSignalNotOpen) {
		t.Errorf("skipping ahead: %v", err)
	}
	r.Answer(1, r.Answers[0], start)
	if _, err := r.Answer(1, r.Answers[0], start); !errors.Is(err, ErrSignalNotOpen) {
		t.Errorf("answering twice: %v", err)
	}
	if r.Mistakes != 0 {
		t.Errorf("rejected answers counted as %d mistakes", r.Mistakes)
	}
	for signal, want := range map[int]bool{0: false, 1: true, 2: true, 3: false, 6: false} {
		if r.Audible(signal) != want {
			t.Errorf("Audible(%d) = %v", signal, !want)
		}
	}
}

func TestRunExpiresAtItsDeadline(t *testing.T) {
	r := newRun(t)
	if r.Settle(r.Deadline.Add(-time.Nanosecond)) {
		t.Fatal("expired early")
	}
	if !r.Settle(r.Deadline.Add(time.Hour)) || r.Status != Expired {
		t.Fatalf("status %s", r.Status)
	}
	if r.Elapsed() != 30*time.Minute {
		t.Errorf("elapsed %s, want the full limit however late it was settled", r.Elapsed())
	}
}

func TestFinalStatesAreFinal(t *testing.T) {
	ends := map[Status]func(*Run){
		Completed: func(r *Run) {
			for i, a := range r.Answers {
				r.Answer(i+1, a, start)
			}
		},
		Stopped: func(r *Run) { r.Stop(start) },
		Expired: func(r *Run) { r.Settle(r.Deadline) },
	}
	for want, end := range ends {
		r := newRun(t)
		end(r)
		late := r.Deadline.Add(time.Hour)
		_, answerErr := r.Answer(1, r.Answers[0], late)
		if !errors.Is(answerErr, ErrRunOver) || !errors.Is(r.Stop(late), ErrRunOver) || r.Settle(late) || r.Status != want {
			t.Errorf("%s could be left: now %s", want, r.Status)
		}
	}
}

func TestEveryLevelMakesPlayableSignals(t *testing.T) {
	for length, list := range words {
		for _, w := range list {
			if len(w) != length {
				t.Errorf("%q is listed under length %d", w, length)
			}
		}
	}
	for _, level := range Levels {
		for i, answer := range level.answers() {
			for j, group := range strings.Split(answer, " ") {
				if len(group) != level.shapes[i][j] || strings.Trim(group, alphabet) != "" {
					t.Errorf("%s signal %d: bad group %q", level.ID, i+1, group)
				}
			}
		}
	}
}
