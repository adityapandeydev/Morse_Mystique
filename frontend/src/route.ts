import type { Level, Run } from "./api";
import type { Session } from "./session";

/** What to show, with everything that screen needs to show it. */
export type Screen =
  | { name: "checking" }
  | { name: "offline" }
  | { name: "base"; expired: boolean }
  | { name: "stairs"; callsign: string; levels: Level[]; lastLevel: string }
  | { name: "watch"; run: Run; level: Level }
  | { name: "dawn"; id: string; run: Run | null; levels: Level[] }
  | { name: "chart"; level: Level; levels: Level[]; callsign: string | null };

/** The camera climbs when the next screen is on a higher floor. */
export const floorOf: Record<Screen["name"], number> = {
  checking: -1,
  offline: -1,
  base: 0,
  stairs: 1,
  watch: 2,
  dawn: 3,
  chart: 4,
};

export const titleOf: Record<Screen["name"], string> = {
  checking: "Morse Mystique",
  offline: "Can't connect · Morse Mystique",
  base: "Morse Mystique",
  stairs: "Pick your weather · Morse Mystique",
  watch: "On watch · Morse Mystique",
  dawn: "Your result · Morse Mystique",
  chart: "Best watches · Morse Mystique",
};

export const keyOf = (screen: Screen) => (screen.name === "dawn" ? `dawn ${screen.id}` : screen.name);

/**
 * The only place that decides which screen someone sees. It returns the path
 * that screen belongs to, which differs from the given path on a redirect.
 */
export function resolve(path: string, session: Session): { path: string; screen: Screen } {
  if (session.state === "checking" || session.state === "offline") {
    return { path, screen: { name: session.state } };
  }
  const { levels } = session;
  const [, page, id] = path.split("/");

  if (page === "leaderboard") {
    const level = levels.find((l) => l.id === id) ?? levels[0];
    return {
      path: `/leaderboard/${level.id}`,
      screen: { name: "chart", level, levels, callsign: session.state === "player" ? session.callsign : null },
    };
  }
  if (session.state === "guest") {
    return { path: "/", screen: { name: "base", expired: session.expired } };
  }

  const { run, callsign } = session;
  const active = run?.status === "active";
  const dawn = (runId: string) => ({
    path: `/runs/${runId}`,
    screen: { name: "dawn" as const, id: runId, run: run?.id === runId ? run : null, levels },
  });

  if (page === "runs" && id && !(active && run.id === id)) return dawn(id);
  if (active) {
    const level = levels.find((l) => l.id === run.level) ?? levels[0];
    return { path: "/watch", screen: { name: "watch", run, level } };
  }
  if (page === "watch" && run) return dawn(run.id);
  return { path: "/stairs", screen: { name: "stairs", callsign, levels, lastLevel: run?.level ?? levels[0].id } };
}
