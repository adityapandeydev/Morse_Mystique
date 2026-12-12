package api

import (
	"crypto/rand"
	"errors"
	"net/http"
	"regexp"
	"time"

	"golang.org/x/crypto/bcrypt"

	"github.com/adityapandeydev/Morse_Mystique/backend/internal/store"
)

const (
	cookieName  = "session"
	sessionLife = 30 * 24 * time.Hour
)

var callsignPattern = regexp.MustCompile(`^[A-Za-z0-9_-]{3,16}$`)

type credentials struct {
	Callsign string `json:"callsign"`
	Password string `json:"password"`
}

type playerView struct {
	Callsign string `json:"callsign"`
	// Run is the run in progress, if any, so a reload can return to it.
	Run *runView `json:"run"`
}

func (s *Server) signUp(w http.ResponseWriter, r *http.Request) {
	c, err := s.credentials(w, r)
	if err != nil {
		s.fail(w, r, err)
		return
	}
	if !callsignPattern.MatchString(c.Callsign) {
		s.fail(w, r, badInput("bad_callsign"))
		return
	}
	if len(c.Password) < 8 || len(c.Password) > 72 { // bcrypt reads 72 bytes at most
		s.fail(w, r, badInput("bad_password"))
		return
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(c.Password), bcrypt.DefaultCost)
	if err != nil {
		s.fail(w, r, err)
		return
	}
	p, err := s.store.CreatePlayer(r.Context(), c.Callsign, hash)
	if err != nil {
		s.fail(w, r, err)
		return
	}
	s.openSession(w, r, p, http.StatusCreated)
}

// absentHash is compared when a callsign does not exist, so that the reply
// takes as long as it does for a wrong password.
var absentHash, _ = bcrypt.GenerateFromPassword([]byte(rand.Text()), bcrypt.DefaultCost)

func (s *Server) signIn(w http.ResponseWriter, r *http.Request) {
	c, err := s.credentials(w, r)
	if err != nil {
		s.fail(w, r, err)
		return
	}
	p, err := s.store.PlayerByCallsign(r.Context(), c.Callsign)
	if errors.Is(err, store.ErrNotFound) {
		p.PasswordHash = absentHash
	} else if err != nil {
		s.fail(w, r, err)
		return
	}
	if bcrypt.CompareHashAndPassword(p.PasswordHash, []byte(c.Password)) != nil {
		s.fail(w, r, errCredentials)
		return
	}
	s.openSession(w, r, p, http.StatusOK)
}

func (s *Server) credentials(w http.ResponseWriter, r *http.Request) (c credentials, err error) {
	if !s.authLimit.allow(s.clientIP(r)) {
		return c, errTooMany
	}
	err = readJSON(w, r, &c)
	return c, err
}

func (s *Server) openSession(w http.ResponseWriter, r *http.Request, p store.Player, status int) {
	token := rand.Text()
	if err := s.store.CreateSession(r.Context(), token, p.ID, s.now().Add(sessionLife)); err != nil {
		s.fail(w, r, err)
		return
	}
	s.setCookie(w, token, int(sessionLife.Seconds()))
	s.writePlayer(w, r, p, status)
}

func (s *Server) signOut(w http.ResponseWriter, r *http.Request) {
	if cookie, err := r.Cookie(cookieName); err == nil {
		if err := s.store.DeleteSession(r.Context(), cookie.Value); err != nil {
			s.fail(w, r, err)
			return
		}
	}
	s.setCookie(w, "", -1)
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) setCookie(w http.ResponseWriter, value string, maxAge int) {
	http.SetCookie(w, &http.Cookie{
		Name: cookieName, Value: value, Path: "/", MaxAge: maxAge,
		HttpOnly: true, Secure: s.CookieSecure, SameSite: http.SameSiteLaxMode,
	})
}

func (s *Server) session(w http.ResponseWriter, r *http.Request, p store.Player) {
	s.writePlayer(w, r, p, http.StatusOK)
}

func (s *Server) writePlayer(w http.ResponseWriter, r *http.Request, p store.Player, status int) {
	view := playerView{Callsign: p.Callsign}
	run, err := s.store.ActiveRun(r.Context(), p.ID, s.now())
	switch {
	case err == nil:
		view.Run = s.viewRun(run)
	case !errors.Is(err, store.ErrNotFound):
		s.fail(w, r, err)
		return
	}
	writeJSON(w, status, view)
}

// player wraps handlers that need someone signed in.
func (s *Server) player(next func(http.ResponseWriter, *http.Request, store.Player)) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		cookie, err := r.Cookie(cookieName)
		if err != nil {
			s.fail(w, r, errSignedOut)
			return
		}
		p, err := s.store.PlayerBySession(r.Context(), cookie.Value, s.now())
		if errors.Is(err, store.ErrNotFound) {
			err = errSignedOut
		}
		if err != nil {
			s.fail(w, r, err)
			return
		}
		next(w, r, p)
	}
}
