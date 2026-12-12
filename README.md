# Morse Mystique

Five Morse signals, one clock. Pick a level, listen, type what you hear and see
how your time compares on the leaderboard.

## Run it

You need Go, Bun and Postgres. Once, copy `backend/.env.example` to
`backend/.env` and fill in the database URLs. Then, from this folder:

```sh
bun dev
```

That starts both servers and creates the tables on first start. Open the site at
http://localhost:5173. Ctrl+C stops both.

In production the Go server does everything: run `bun run build` in `frontend/`
and the server hosts the result from `SITE_DIR`, so there is one origin and no
CORS.

| Check | In `backend/` | In `frontend/` |
|---|---|---|
| Tests | `go test ./...` | `bun run test` |
| Lint | `go vet ./...` | `bun run lint` |

## Frontend

React, TypeScript, Vite and Tailwind, in `frontend/`. The site is a lighthouse:
every screen is a floor, and changing screen moves the camera up or down to it.

| File | Holds |
|---|---|
| `src/api.ts` | requests and their types |
| `src/session.ts` | who is signed in and their current run |
| `src/route.ts` | which screen to show for a path and a session |
| `src/Tower.tsx` | the camera that moves between screens |
| `src/screens/` | one file per screen |
| `src/scenes/` | the drawings behind them |
| `src/sound/` | playing a signal and lighting the lamp with it |
| `src/index.css` | theme, layout and motion |

Every duration is a whole number of dits, the unit of Morse timing: one dit at
10 words a minute is 120 ms. With reduced motion turned on, nothing moves. Only
the small lamp blinks with the code, because flashing a large area that fast is
a risk for photosensitive players.

## Backend

Go and Postgres, in `backend/`.

To remove a player and all their runs: `go run ./cmd/server remove-player <callsign>`.

| Package | Holds |
|---|---|
| `internal/morse` | text to Morse to WAV audio |
| `internal/game` | levels and the rules of a run |
| `internal/store` | Postgres queries and migrations |
| `internal/api` | HTTP handlers, sessions and rate limits |

### A run

The server makes new random signals for every run and is the only judge of
answers, order and time.

```
active ──┬─▶ completed   all five signals decoded
         ├─▶ stopped     the player finished early
         └─▶ expired     time ran out
```

Each wrong answer adds 10 seconds. Runs rank by signals decoded, then by time.

| Level | Speed | Limit | Signals |
|---|---|---|---|
| `calm` | 10 wpm | 30 min | short words |
| `swell` | 13 wpm | 20 min | letters and digits |
| `storm` | 20 wpm | 15 min | longer letters and digits |

### API

Requests and replies are JSON. Errors look like `{"error": "run_over"}`. The
session is an HttpOnly cookie.

| Request | Body | Does |
|---|---|---|
| `POST /api/players` | `callsign`, `password` | sign up and sign in |
| `POST /api/session` | `callsign`, `password` | sign in |
| `GET /api/session` | | who is signed in, and their active run |
| `DELETE /api/session` | | sign out |
| `GET /api/levels` | | the levels |
| `GET /api/levels/{level}/leaderboard` | | each player's best run, top 50 |
| `POST /api/runs` | `level` | start a run |
| `GET /api/runs/{id}` | | a run of yours |
| `POST /api/runs/{id}/answers` | `signal`, `text` | answer the open signal |
| `POST /api/runs/{id}/stop` | | finish early |
| `GET /api/runs/{id}/signals/{n}/audio` | | hear a signal |
| `GET /healthz` | | check the server and database |
