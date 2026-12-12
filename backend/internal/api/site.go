package api

import (
	"io/fs"
	"net/http"
	"os"
	"strings"
)

// Inline styles are allowed because scenes set positions and delays on elements.
const sitePolicy = "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; " +
	"object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"

// site serves the built frontend. A path that is not a file gets the page
// itself, because the frontend does its own routing.
func site(dir string) http.Handler {
	files := os.DirFS(dir)
	server := http.FileServerFS(files)
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet && r.Method != http.MethodHead {
			w.Header().Set("Allow", "GET, HEAD")
			writeError(w, http.StatusMethodNotAllowed, "method_not_allowed")
			return
		}
		w.Header().Set("Content-Security-Policy", sitePolicy)
		w.Header().Set("Referrer-Policy", "same-origin")
		w.Header().Set("Cache-Control", "no-cache")

		name := strings.TrimPrefix(r.URL.Path, "/")
		info, err := fs.Stat(files, name)
		switch {
		case err != nil && strings.HasPrefix(name, "assets/"):
			http.NotFound(w, r) // a file from an older build, not a page
			return
		case err != nil || info.IsDir():
			http.ServeFileFS(w, r, files, "index.html")
			return
		case strings.HasPrefix(name, "assets/"):
			// Their names change whenever their contents do.
			w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
		}
		server.ServeHTTP(w, r)
	})
}
