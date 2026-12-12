// Package api serves the game over HTTP.
package api

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"net"
	"net/http"
	"strings"
	"time"

	"github.com/adityapandeydev/Morse_Mystique/backend/internal/game"
	"github.com/adityapandeydev/Morse_Mystique/backend/internal/store"
)

type Config struct {
	CookieSecure bool
	TrustProxy   bool
	// SiteDir is the built frontend. Empty serves the API alone.
	SiteDir string
}

type Server struct {
	Config
	store *store.Store
	log   *slog.Logger
	now   func() time.Time

	authLimit   *limiter
	answerLimit *limiter
}

func New(s *store.Store, log *slog.Logger, cfg Config) *Server {
	return &Server{
		Config: cfg,
		store:  s,
		log:    log,
		// Postgres keeps microseconds. Truncating here keeps both sides equal.
		now:         func() time.Time { return time.Now().UTC().Truncate(time.Microsecond) },
		authLimit:   newLimiter(6*time.Second, 10),
		answerLimit: newLimiter(time.Second, 5),
	}
}

func (s *Server) Handler() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /healthz", s.health)

	mux.HandleFunc("POST /api/players", s.signUp)
	mux.HandleFunc("GET /api/session", s.player(s.session))
	mux.HandleFunc("POST /api/session", s.signIn)
	mux.HandleFunc("DELETE /api/session", s.signOut)

	mux.HandleFunc("GET /api/levels", s.levels)
	mux.HandleFunc("GET /api/levels/{level}/leaderboard", s.leaderboard)

	mux.HandleFunc("POST /api/runs", s.player(s.startRun))
	mux.HandleFunc("GET /api/runs/{id}", s.player(s.getRun))
	mux.HandleFunc("POST /api/runs/{id}/answers", s.player(s.answer))
	mux.HandleFunc("POST /api/runs/{id}/stop", s.player(s.stopRun))
	mux.HandleFunc("GET /api/runs/{id}/signals/{signal}/audio", s.player(s.audio))

	mux.HandleFunc("/api/", func(w http.ResponseWriter, r *http.Request) { s.fail(w, r, store.ErrNotFound) })
	if s.SiteDir != "" {
		mux.Handle("/", site(s.SiteDir))
	}

	// Cookies carry the session, so writes from other sites are refused.
	return s.observe(http.NewCrossOriginProtection().Handler(mux))
}

// observe wraps every request with a timeout, safe headers, a log line and a
// guard that turns a panic into a 500.
func (s *Server) observe(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		started := time.Now()
		ctx, cancel := context.WithTimeout(r.Context(), 10*time.Second)
		defer cancel()
		rec := &recorder{ResponseWriter: w, status: http.StatusOK}
		defer func() {
			if v := recover(); v != nil {
				s.log.Error("panic", "value", v, "path", r.URL.Path)
				writeError(rec, http.StatusInternalServerError, "internal")
			}
			s.log.Info("request", "method", r.Method, "path", r.URL.Path, "status", rec.status, "ms", time.Since(started).Milliseconds())
		}()
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'")
		w.Header().Set("Cache-Control", "no-store")
		next.ServeHTTP(rec, r.WithContext(ctx))
	})
}

type recorder struct {
	http.ResponseWriter
	status int
}

func (r *recorder) WriteHeader(status int) {
	r.status = status
	r.ResponseWriter.WriteHeader(status)
}

func (s *Server) health(w http.ResponseWriter, r *http.Request) {
	if err := s.store.Ping(r.Context()); err != nil {
		s.log.Error("health check", "err", err)
		writeError(w, http.StatusServiceUnavailable, "unavailable")
		return
	}
	writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

// badInput is a client mistake. Its text is the error code sent back.
type badInput string

func (e badInput) Error() string { return string(e) }

var (
	errSignedOut   = errors.New("signed out")
	errCredentials = errors.New("wrong callsign or password")
	errTooMany     = errors.New("too many requests")
)

// fail maps an error to a status and a stable code the frontend can switch on.
func (s *Server) fail(w http.ResponseWriter, r *http.Request, err error) {
	var bad badInput
	switch {
	case errors.As(err, &bad):
		writeError(w, http.StatusBadRequest, string(bad))
	case errors.Is(err, errSignedOut):
		writeError(w, http.StatusUnauthorized, "signed_out")
	case errors.Is(err, errCredentials):
		writeError(w, http.StatusUnauthorized, "wrong_credentials")
	case errors.Is(err, store.ErrNotFound):
		writeError(w, http.StatusNotFound, "not_found")
	case errors.Is(err, store.ErrCallsignTaken):
		writeError(w, http.StatusConflict, "callsign_taken")
	case errors.Is(err, store.ErrRunActive):
		writeError(w, http.StatusConflict, "run_active")
	case errors.Is(err, game.ErrRunOver):
		writeError(w, http.StatusConflict, "run_over")
	case errors.Is(err, game.ErrSignalNotOpen):
		writeError(w, http.StatusConflict, "signal_not_open")
	case errors.Is(err, errTooMany):
		writeError(w, http.StatusTooManyRequests, "too_many_requests")
	default:
		s.log.Error("request failed", "method", r.Method, "path", r.URL.Path, "err", err)
		writeError(w, http.StatusInternalServerError, "internal")
	}
}

func writeError(w http.ResponseWriter, status int, code string) {
	writeJSON(w, status, map[string]string{"error": code})
}

func writeJSON(w http.ResponseWriter, status int, body any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	json.NewEncoder(w).Encode(body) // fails only if the client has gone
}

func readJSON(w http.ResponseWriter, r *http.Request, into any) error {
	dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, 4<<10))
	dec.DisallowUnknownFields()
	if dec.Decode(into) != nil {
		return badInput("bad_request")
	}
	return nil
}

func (s *Server) clientIP(r *http.Request) string {
	if s.TrustProxy {
		// The last entry is the one our own proxy added. Earlier ones can be
		// forged. Proxies may also send the header more than once.
		hops := strings.Split(strings.Join(r.Header.Values("X-Forwarded-For"), ","), ",")
		if ip := strings.TrimSpace(hops[len(hops)-1]); ip != "" {
			return ip
		}
	}
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		return r.RemoteAddr
	}
	return host
}
