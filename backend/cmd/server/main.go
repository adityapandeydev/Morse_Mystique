// Command server runs the Morse Mystique API.
//
//	server                           serve the API
//	server remove-player <callsign>  delete a player and all their runs
package main

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"strconv"
	"syscall"
	"time"

	"github.com/joho/godotenv"

	"github.com/adityapandeydev/Morse_Mystique/backend/internal/api"
	"github.com/adityapandeydev/Morse_Mystique/backend/internal/store"
)

func main() {
	log := slog.New(slog.NewJSONHandler(os.Stdout, nil))
	if err := run(log, os.Args[1:]); err != nil {
		log.Error("exit", "err", err)
		os.Exit(1)
	}
}

func run(log *slog.Logger, args []string) error {
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	// Production sets real environment variables, so a missing file is fine.
	if err := godotenv.Load(); err != nil && !errors.Is(err, os.ErrNotExist) {
		return fmt.Errorf("read .env: %w", err)
	}
	url := os.Getenv("DATABASE_URL")
	if url == "" {
		return errors.New("DATABASE_URL is not set")
	}
	addr := os.Getenv("ADDR")
	if addr == "" {
		addr = "localhost:5000"
	}
	secure, err := envBool("COOKIE_SECURE", true)
	if err != nil {
		return err
	}
	trustProxy, err := envBool("TRUST_PROXY", false)
	if err != nil {
		return err
	}

	db, err := store.Open(ctx, url)
	if err != nil {
		return err
	}
	defer db.Close()

	switch {
	case len(args) == 2 && args[0] == "remove-player":
		return db.DeletePlayer(ctx, args[1])
	case len(args) > 0:
		return errors.New("usage: server [remove-player <callsign>]")
	}

	cfg := api.Config{CookieSecure: secure, TrustProxy: trustProxy, SiteDir: os.Getenv("SITE_DIR")}
	go sweep(ctx, log, db)
	return serve(ctx, log, &http.Server{
		Addr:              addr,
		Handler:           api.New(db, log, cfg).Handler(),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       10 * time.Second,
		WriteTimeout:      30 * time.Second,
		IdleTimeout:       2 * time.Minute,
	})
}

// serve runs until ctx ends, then gives open requests time to finish.
func serve(ctx context.Context, log *slog.Logger, srv *http.Server) error {
	failed := make(chan error, 1)
	go func() { failed <- srv.ListenAndServe() }()
	log.Info("listening", "addr", srv.Addr)
	select {
	case err := <-failed:
		return err
	case <-ctx.Done():
	}
	log.Info("shutting down")
	grace, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	return srv.Shutdown(grace)
}

func sweep(ctx context.Context, log *slog.Logger, db *store.Store) {
	tick := time.Tick(30 * time.Second)
	for {
		if err := db.Sweep(ctx, time.Now().UTC()); err != nil && ctx.Err() == nil {
			log.Error("sweep", "err", err)
		}
		select {
		case <-ctx.Done():
			return
		case <-tick:
		}
	}
}

func envBool(key string, fallback bool) (bool, error) {
	v := os.Getenv(key)
	if v == "" {
		return fallback, nil
	}
	b, err := strconv.ParseBool(v)
	if err != nil {
		return false, fmt.Errorf("%s must be true or false, not %q", key, v)
	}
	return b, nil
}
