import { describe, expect, it } from "vitest";
import type { Level, Run } from "./api";
import { resolve } from "./route";
import { withRun, type Session } from "./session";

const level = (id: string): Level => ({ id, wpm: 10, limitSeconds: 1800, signals: 5, mistakePenaltyMs: 10_000 });
const levels = [level("calm"), level("storm")];

const run = (status: Run["status"], id = "r1"): Run => ({
  id,
  level: "storm",
  status,
  signals: [],
  mistakes: 0,
  startedAt: "",
  deadline: "",
  endedAt: null,
  elapsedMs: 0,
  clockSkewMs: 0,
});

const guest: Session = { state: "guest", levels, expired: false };
const player = (latest: Run | null): Session => ({ state: "player", levels, callsign: "ada", run: latest });

const where = (path: string, session: Session) => {
  const { path: to, screen } = resolve(path, session);
  return `${screen.name} ${to}`;
};

describe("resolve", () => {
  it.each([
    ["/", guest, "base /"],
    ["/watch", guest, "base /"],
    ["/runs/r1", guest, "base /"],
    ["/leaderboard", guest, "chart /leaderboard/calm"],
    ["/leaderboard/storm", guest, "chart /leaderboard/storm"],
    ["/leaderboard/nope", guest, "chart /leaderboard/calm"],

    ["/", player(null), "stairs /stairs"],
    ["/watch", player(null), "stairs /stairs"],
    ["/nope", player(null), "stairs /stairs"],
    ["/runs/old", player(null), "dawn /runs/old"],

    ["/stairs", player(run("active")), "watch /watch"],
    ["/runs/r1", player(run("active")), "watch /watch"],
    ["/runs/old", player(run("active")), "dawn /runs/old"],
    ["/leaderboard/calm", player(run("active")), "chart /leaderboard/calm"],

    ["/watch", player(run("completed")), "dawn /runs/r1"],
    ["/watch", player(run("expired")), "dawn /runs/r1"],
    ["/stairs", player(run("stopped")), "stairs /stairs"],
  ])("%s", (path, session, expected) => {
    expect(where(path, session)).toBe(expected);
  });

  it("settles after one redirect", () => {
    for (const session of [guest, player(null), player(run("active")), player(run("stopped"))]) {
      for (const path of ["/", "/stairs", "/watch", "/runs/r1", "/leaderboard", "/x/y"]) {
        const first = resolve(path, session);
        expect(resolve(first.path, session)).toEqual(first);
      }
    }
  });

  it("keeps the path while the session is unknown", () => {
    expect(where("/runs/r1", { state: "checking" })).toBe("checking /runs/r1");
  });
});

describe("withRun", () => {
  it("never reopens a finished run", () => {
    const over = player(run("completed"));
    expect(withRun(over, run("active"))).toBe(over);
  });

  it("accepts the next run", () => {
    expect(withRun(player(run("completed")), run("active", "r2"))).toMatchObject({ run: { id: "r2" } });
  });

  it("ignores runs once signed out", () => {
    expect(withRun(guest, run("active"))).toBe(guest);
  });
});
