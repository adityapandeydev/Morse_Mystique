package api

import (
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestSite(t *testing.T) {
	dir := t.TempDir()
	for name, text := range map[string]string{"dist/index.html": "the page", "dist/assets/app.js": "the script", "secret": "the secret"} {
		path := filepath.Join(dir, filepath.FromSlash(name))
		if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(path, []byte(text), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	handler := site(filepath.Join(dir, "dist"))

	for _, c := range []struct {
		method, path string
		status       int
		body, cache  string
	}{
		{"GET", "/", 200, "the page", "no-cache"},
		{"GET", "/runs/some-id", 200, "the page", "no-cache"},
		{"GET", "/assets", 200, "the page", "no-cache"},
		{"GET", "/assets/app.js", 200, "the script", "immutable"},
		{"GET", "/assets/old.js", 404, "not found", ""},
		{"GET", "/../secret", 400, "invalid", ""},
		{"POST", "/", 405, "method_not_allowed", ""},
	} {
		r := httptest.NewRequest(c.method, "/", nil)
		r.URL.Path = c.path
		w := httptest.NewRecorder()
		handler.ServeHTTP(w, r)
		if w.Code != c.status || !strings.Contains(w.Body.String(), c.body) || !strings.Contains(w.Header().Get("Cache-Control"), c.cache) {
			t.Errorf("%s %s: got %d %q, cache %q", c.method, c.path, w.Code, w.Body, w.Header().Get("Cache-Control"))
		}
	}
}

func TestUnknownAPIPathIsNotThePage(t *testing.T) {
	e := setup(t)
	if code := (&client{env: e}).want(http.StatusNotFound, "GET", "/api/nope", nil, nil); code != "not_found" {
		t.Errorf("got %q", code)
	}
}
