package api

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/joho/godotenv"

	"github.com/adityapandeydev/Morse_Mystique/backend/internal/store"
)

// These tests drive the real handlers against a real Postgres. Each one gets a
// schema of its own, dropped at the end.

type env struct {
	t   *testing.T
	srv *httptest.Server
	api *Server
	db  *pgx.Conn // for looking behind the API
	url string

	mu     sync.Mutex
	offset time.Duration
}

func setup(t *testing.T) *env {
	t.Helper()
	godotenv.Load("../../.env")
	base := os.Getenv("TEST_DATABASE_URL")
	if base == "" {
		t.Skip("TEST_DATABASE_URL is not set")
	}
	ctx := context.Background()
	u, err := url.Parse(base)
	if err != nil {
		t.Fatal(err)
	}
	schema := fmt.Sprintf("test_%d", time.Now().UnixNano())
	q := u.Query()
	q.Set("search_path", schema)
	u.RawQuery = q.Encode()

	db, err := pgx.Connect(ctx, u.String())
	if err != nil {
		t.Fatal(err)
	}
	if _, err := db.Exec(ctx, "CREATE SCHEMA "+schema); err != nil {
		t.Fatal(err)
	}
	st, err := store.Open(ctx, u.String())
	if err != nil {
		t.Fatal(err)
	}
	e := &env{t: t, db: db, url: u.String(), api: New(st, slog.New(slog.DiscardHandler), Config{CookieSecure: false})}
	realNow := e.api.now
	e.api.now = func() time.Time {
		e.mu.Lock()
		defer e.mu.Unlock()
		return realNow().Add(e.offset)
	}
	// Generous limits: only the rate limit test wants to meet them.
	e.api.authLimit = newLimiter(time.Millisecond, 1000)
	e.api.answerLimit = newLimiter(time.Millisecond, 1000)
	e.srv = httptest.NewServer(e.api.Handler())
	t.Cleanup(func() {
		e.srv.Close()
		st.Close()
		db.Exec(ctx, "DROP SCHEMA "+schema+" CASCADE")
		db.Close(ctx)
	})
	return e
}

func (e *env) wait(d time.Duration) {
	e.mu.Lock()
	defer e.mu.Unlock()
	e.offset += d
}

type client struct {
	*env
	cookie *http.Cookie
}

func (c *client) do(method, path string, body any, header ...string) (*http.Response, []byte) {
	c.t.Helper()
	var r io.Reader
	if body != nil {
		b, _ := json.Marshal(body)
		r = bytes.NewReader(b)
	}
	req, _ := http.NewRequest(method, c.srv.URL+path, r)
	if c.cookie != nil {
		req.AddCookie(c.cookie)
	}
	for i := 0; i < len(header); i += 2 {
		req.Header.Set(header[i], header[i+1])
	}
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		c.t.Fatal(err)
	}
	defer res.Body.Close()
	out, _ := io.ReadAll(res.Body)
	for _, ck := range res.Cookies() {
		if ck.Name == cookieName {
			c.cookie = ck
		}
	}
	return res, out
}

// want sends a request, checks the status and decodes the reply. For errors it
// returns the error code.
func (c *client) want(status int, method, path string, body, into any) string {
	c.t.Helper()
	res, out := c.do(method, path, body)
	if res.StatusCode != status {
		c.t.Fatalf("%s %s: status %d, want %d: %s", method, path, res.StatusCode, status, out)
	}
	if into != nil {
		if err := json.Unmarshal(out, into); err != nil {
			c.t.Fatal(err)
		}
	}
	var e struct{ Error string }
	json.Unmarshal(out, &e)
	return e.Error
}

func (e *env) signUp(callsign string) *client {
	e.t.Helper()
	c := &client{env: e}
	c.want(201, "POST", "/api/players", credentials{callsign, "correct horse"}, nil)
	return c
}

func (c *client) start(level string) runView {
	c.t.Helper()
	var run runView
	c.want(201, "POST", "/api/runs", map[string]string{"level": level}, &run)
	return run
}

func (c *client) answers(runID string) []string {
	c.t.Helper()
	var out []string
	if err := c.db.QueryRow(context.Background(), `SELECT answers FROM runs WHERE id = $1`, runID).Scan(&out); err != nil {
		c.t.Fatal(err)
	}
	return out
}

func (c *client) board(level string) []scoreView {
	c.t.Helper()
	var out []scoreView
	c.want(200, "GET", "/api/levels/"+level+"/leaderboard", nil, &out)
	return out
}

type answerBody struct {
	Signal int    `json:"signal"`
	Text   string `json:"text"`
}

type answerReply struct {
	Correct bool
	Run     runView
}

func TestAccounts(t *testing.T) {
	e := setup(t)
	c := e.signUp("Marconi")
	if !c.cookie.HttpOnly || c.cookie.SameSite != http.SameSiteLaxMode {
		t.Errorf("weak session cookie: %v", c.cookie)
	}
	anon := &client{env: e}
	for _, tc := range []struct {
		status     int
		path       string
		body       any
		code, name string
	}{
		{409, "/api/players", credentials{"MARCONI", "correct horse"}, "callsign_taken", "same name, other case"},
		{400, "/api/players", credentials{"a b", "correct horse"}, "bad_callsign", "space in callsign"},
		{400, "/api/players", credentials{"Tesla", "short"}, "bad_password", "short password"},
		{400, "/api/players", credentials{"Tesla", strings.Repeat("x", 73)}, "bad_password", "long password"},
		{400, "/api/players", map[string]any{"callsign": 5}, "bad_request", "wrong type"},
		{401, "/api/session", credentials{"Marconi", "wrong"}, "wrong_credentials", "wrong password"},
		{401, "/api/session", credentials{"Nobody", "wrong"}, "wrong_credentials", "unknown callsign"},
	} {
		if code := anon.want(tc.status, "POST", tc.path, tc.body, nil); code != tc.code {
			t.Errorf("%s: code %q, want %q", tc.name, code, tc.code)
		}
	}
	if code := anon.want(401, "GET", "/api/session", nil, nil); code != "signed_out" {
		t.Errorf("code %q", code)
	}

	anon.want(200, "POST", "/api/session", credentials{"marconi", "correct horse"}, nil)
	var me playerView
	anon.want(200, "GET", "/api/session", nil, &me)
	if me.Callsign != "Marconi" || me.Run != nil {
		t.Errorf("session: %+v", me)
	}

	old := *c.cookie
	c.want(204, "DELETE", "/api/session", nil, nil)
	c.cookie = &old
	c.want(401, "GET", "/api/session", nil, nil)

	e.wait(sessionLife)
	anon.want(401, "GET", "/api/session", nil, nil)
}

func TestPlayingARunToTheEnd(t *testing.T) {
	e := setup(t)
	c := e.signUp("Marconi")
	run := c.start("calm")
	if run.Status != "active" || run.Signals[0].State != signalOpen || run.Signals[1].State != signalLocked {
		t.Fatalf("new run: %+v", run)
	}
	if code := c.want(409, "POST", "/api/runs", map[string]string{"level": "storm"}, nil); code != "run_active" {
		t.Errorf("second run: %q", code)
	}
	var me playerView
	c.want(200, "GET", "/api/session", nil, &me)
	if me.Run == nil || me.Run.ID != run.ID {
		t.Error("the session does not lead back to the active run")
	}

	path := "/api/runs/" + run.ID + "/answers"
	var reply answerReply
	c.want(200, "POST", path, answerBody{1, "wrong"}, &reply)
	if reply.Correct || reply.Run.Mistakes != 1 {
		t.Errorf("wrong answer: %+v", reply)
	}
	for i, text := range c.answers(run.ID) {
		e.wait(time.Minute)
		reply = answerReply{}
		c.want(200, "POST", path, answerBody{i + 1, text}, &reply)
		if !reply.Correct || reply.Run.Signals[i].SplitMs < 60_000 {
			t.Fatalf("signal %d: %+v", i+1, reply)
		}
	}
	if got := reply.Run; got.Status != "completed" || got.ElapsedMs < 310_000 || got.ElapsedMs > 315_000 {
		t.Errorf("want five minutes plus a 10s penalty, got %s after %dms", got.Status, got.ElapsedMs)
	}
	if code := c.want(409, "POST", path, answerBody{5, "late"}, nil); code != "run_over" {
		t.Errorf("answer after the end: %q", code)
	}
	if code := c.want(409, "POST", "/api/runs/"+run.ID+"/stop", nil, nil); code != "run_over" {
		t.Errorf("stop after the end: %q", code)
	}
	if b := c.board("calm"); len(b) != 1 || b[0].Callsign != "Marconi" || b[0].Decoded != 5 || b[0].ElapsedMs != reply.Run.ElapsedMs {
		t.Errorf("leaderboard: %+v", b)
	}
	if b := c.board("storm"); len(b) != 0 {
		t.Errorf("score leaked into another level: %+v", b)
	}
}

func TestPlayersCannotTouchEachOthersRuns(t *testing.T) {
	e := setup(t)
	run := e.signUp("Marconi").start("calm")
	base := "/api/runs/" + run.ID
	for _, c := range []struct {
		status int
		*client
	}{{404, e.signUp("Mallory")}, {401, &client{env: e}}} {
		c.want(c.status, "GET", base, nil, nil)
		c.want(c.status, "GET", base+"/signals/1/audio", nil, nil)
		c.want(c.status, "POST", base+"/answers", answerBody{1, "x"}, nil)
		c.want(c.status, "POST", base+"/stop", nil, nil)
	}
}

func TestUnsolvedAnswersStaySecret(t *testing.T) {
	e := setup(t)
	c := e.signUp("Marconi")
	run := c.start("storm")
	answers := c.answers(run.ID)
	_, body := c.do("GET", "/api/runs/"+run.ID, nil)
	for _, a := range answers {
		if bytes.Contains(body, []byte(a)) {
			t.Errorf("answer %q sent during the run", a)
		}
	}
	if code := c.want(409, "GET", "/api/runs/"+run.ID+"/signals/2/audio", nil, nil); code != "signal_not_open" {
		t.Errorf("locked audio: %q", code)
	}
	if code := c.want(409, "POST", "/api/runs/"+run.ID+"/answers", answerBody{5, answers[4]}, nil); code != "signal_not_open" {
		t.Errorf("skipping ahead: %q", code)
	}

	var stopped runView
	c.want(200, "POST", "/api/runs/"+run.ID+"/stop", nil, &stopped)
	if s := stopped.Signals[4]; s.State != signalMissed || s.Answer != answers[4] {
		t.Errorf("answers should be shown after the run: %+v", s)
	}
	c.want(404, "GET", "/api/runs/"+run.ID+"/signals/6/audio", nil, nil)
	if b := c.board("storm"); len(b) != 0 {
		t.Errorf("a run with nothing decoded is ranked: %+v", b)
	}
}

func TestAudio(t *testing.T) {
	e := setup(t)
	c := e.signUp("Marconi")
	path := "/api/runs/" + c.start("calm").ID + "/signals/1/audio"
	res, body := c.do("GET", path, nil)
	if res.StatusCode != 200 || res.Header.Get("Content-Type") != "audio/wav" || !bytes.HasPrefix(body, []byte("RIFF")) {
		t.Fatalf("status %d, type %q", res.StatusCode, res.Header.Get("Content-Type"))
	}
	res, part := c.do("GET", path, nil, "Range", "bytes=0-1")
	if res.StatusCode != 206 || string(part) != "RI" {
		t.Errorf("range request: status %d, %d bytes", res.StatusCode, len(part))
	}
}

func TestRunsExpire(t *testing.T) {
	e := setup(t)
	c := e.signUp("Marconi")
	first := c.start("calm")
	c.want(200, "POST", "/api/runs/"+first.ID+"/answers", answerBody{1, c.answers(first.ID)[0]}, nil)
	e.wait(31 * time.Minute)

	// The late answer is refused, and that same request settles the run.
	if code := c.want(409, "POST", "/api/runs/"+first.ID+"/answers", answerBody{2, c.answers(first.ID)[1]}, nil); code != "run_over" {
		t.Errorf("late answer: %q", code)
	}
	var got runView
	c.want(200, "GET", "/api/runs/"+first.ID, nil, &got)
	if got.Status != "expired" || got.ElapsedMs != 30*60*1000 {
		t.Errorf("%s after %dms", got.Status, got.ElapsedMs)
	}

	// An overdue run nobody asks about does not block a new one.
	c.start("swell")
	e.wait(time.Hour)
	last := c.start("storm")
	c.want(200, "POST", "/api/runs/"+last.ID+"/answers", answerBody{1, c.answers(last.ID)[0]}, nil)

	// The sweep alone gets an abandoned run on to the board.
	e.wait(time.Hour)
	if err := e.api.store.Sweep(context.Background(), e.api.now()); err != nil {
		t.Fatal(err)
	}
	if b := c.board("storm"); len(b) != 1 || b[0].Decoded != 1 {
		t.Errorf("abandoned run: %+v", b)
	}
}

func TestLeaderboardKeepsEachPlayersBest(t *testing.T) {
	e := setup(t)
	play := func(c *client, decode int, took time.Duration) {
		run := c.start("calm")
		e.wait(took)
		for i, text := range c.answers(run.ID)[:decode] {
			c.want(200, "POST", "/api/runs/"+run.ID+"/answers", answerBody{i + 1, text}, nil)
		}
		if decode < 5 {
			c.want(200, "POST", "/api/runs/"+run.ID+"/stop", nil, nil)
		}
	}
	a, b, c := e.signUp("Ada"), e.signUp("Bob"), e.signUp("Cyd")
	play(a, 5, 9*time.Minute)
	play(a, 5, 4*time.Minute)
	play(a, 1, time.Minute)
	play(b, 5, 6*time.Minute)
	play(c, 4, time.Minute)
	var order []string
	for _, s := range a.board("calm") {
		order = append(order, s.Callsign)
	}
	if got := strings.Join(order, " "); got != "Ada Bob Cyd" {
		t.Errorf("order: %s", got)
	}
}

func TestSimultaneousRequests(t *testing.T) {
	e := setup(t)
	c := e.signUp("Marconi")
	count := func(method, path string, body any) map[int]int {
		var mu sync.Mutex
		var wg sync.WaitGroup
		got := map[int]int{}
		for range 12 {
			wg.Go(func() {
				res, _ := (&client{env: e, cookie: c.cookie}).do(method, path, body)
				mu.Lock()
				got[res.StatusCode]++
				mu.Unlock()
			})
		}
		wg.Wait()
		return got
	}
	if got := count("POST", "/api/runs", map[string]string{"level": "calm"}); got[201] != 1 || got[409] != 11 {
		t.Errorf("starts: %v", got)
	}
	var me playerView
	c.want(200, "GET", "/api/session", nil, &me)
	if got := count("POST", "/api/runs/"+me.Run.ID+"/answers", answerBody{1, c.answers(me.Run.ID)[0]}); got[200] != 1 || got[409] != 11 {
		t.Errorf("answers: %v", got)
	}
}

func TestProtection(t *testing.T) {
	e := setup(t)
	c := e.signUp("Marconi")
	res, _ := c.do("POST", "/api/runs", map[string]string{"level": "calm"}, "Sec-Fetch-Site", "cross-site")
	if res.StatusCode != 403 {
		t.Errorf("cross-site write: status %d", res.StatusCode)
	}

	e.api.answerLimit = newLimiter(time.Hour, 2)
	run := c.start("calm")
	path := "/api/runs/" + run.ID + "/answers"
	c.want(200, "POST", path, answerBody{1, "x"}, nil)
	c.want(200, "POST", path, answerBody{1, "x"}, nil)
	c.want(429, "POST", path, answerBody{1, "x"}, nil)

	e.api.authLimit = newLimiter(time.Hour, 1)
	anon := &client{env: e}
	anon.want(401, "POST", "/api/session", credentials{"Marconi", "guess"}, nil)
	anon.want(429, "POST", "/api/session", credentials{"Marconi", "guess"}, nil)
}

func TestClientIPIgnoresForgedHops(t *testing.T) {
	r := httptest.NewRequest("GET", "/", nil)
	r.RemoteAddr = "10.0.0.1:99"
	r.Header.Set("X-Forwarded-For", "1.1.1.1, 2.2.2.2")
	if ip := (&Server{}).clientIP(r); ip != "10.0.0.1" {
		t.Errorf("header used without a trusted proxy: %s", ip)
	}
	if ip := (&Server{Config: Config{TrustProxy: true}}).clientIP(r); ip != "2.2.2.2" {
		t.Errorf("behind a proxy: %s", ip)
	}
}

func TestRemovingAPlayer(t *testing.T) {
	e := setup(t)
	c := e.signUp("Marconi")
	c.start("calm")
	ctx := context.Background()
	if err := e.api.store.DeletePlayer(ctx, "marconi"); err != nil {
		t.Fatal(err)
	}
	c.want(401, "GET", "/api/session", nil, nil)
	if err := e.api.store.DeletePlayer(ctx, "marconi"); !errors.Is(err, store.ErrNotFound) {
		t.Errorf("second delete: %v", err)
	}
	again, err := store.Open(ctx, e.url) // migrations run only once
	if err != nil {
		t.Fatal(err)
	}
	again.Close()
}
