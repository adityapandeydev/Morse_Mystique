import { useCallback, useEffect, useMemo, useState } from "react";
import { api, codeOf, type Level, type Player, type Run } from "./api";

/**
 * Who is here:
 *
 *   checking ──┬─▶ guest ◀──▶ player
 *              └─▶ offline ──▶ checking
 *
 * `expired` marks a guest who was signed out by the server, not by choice.
 */
export type Session =
  | { state: "checking" }
  | { state: "offline" }
  | { state: "guest"; levels: Level[]; expired: boolean }
  | ({ state: "player"; levels: Level[] } & Player);

/** A finished run is final, so a late reply can never reopen it. */
export function withRun(session: Session, run: Run): Session {
  if (session.state !== "player") return session;
  const known = session.run;
  if (known?.id === run.id && known.status !== "active") return session;
  return { ...session, run };
}

async function connect(): Promise<Session> {
  try {
    const [levels, player] = await Promise.all([
      api.levels(),
      api.session().catch((error) => {
        if (codeOf(error) === "signed_out") return null;
        throw error;
      }),
    ]);
    return player ? { state: "player", levels, ...player } : { state: "guest", levels, expired: false };
  } catch {
    return { state: "offline" };
  }
}

export function useSession() {
  const [session, setSession] = useState<Session>({ state: "checking" });

  useEffect(() => {
    let current = true;
    connect().then((next) => current && setSession(next));
    return () => {
      current = false;
    };
  }, []);

  const enter = useCallback((player: Player) => {
    setSession((s) => ("levels" in s ? { state: "player", levels: s.levels, ...player } : s));
  }, []);

  const leave = useCallback((expired: boolean) => {
    setSession((s) => ("levels" in s ? { state: "guest", levels: s.levels, expired } : s));
  }, []);

  /** Wraps calls that need a player, and notices when the session has ended. */
  const asPlayer = useCallback(
    async <T>(call: Promise<T>) => {
      try {
        return await call;
      } catch (error) {
        if (codeOf(error) === "signed_out") leave(true);
        throw error;
      }
    },
    [leave],
  );

  const actions = useMemo(() => {
    const keep = (run: Run) => setSession((s) => withRun(s, run));
    const refreshRun = async (id: string) => keep(await asPlayer(api.run(id)));

    return {
      reconnect: async () => {
        setSession({ state: "checking" });
        setSession(await connect());
      },
      signIn: async (callsign: string, password: string) => enter(await api.signIn(callsign, password)),
      signUp: async (callsign: string, password: string) => enter(await api.signUp(callsign, password)),
      signOut: async () => {
        try {
          await api.signOut();
          leave(false);
        } catch {
          setSession({ state: "offline" });
        }
      },

      startRun: async (level: string) => {
        try {
          keep(await asPlayer(api.startRun(level)));
        } catch (error) {
          if (codeOf(error) !== "run_active") throw error;
          enter(await asPlayer(api.session())); // started in another tab
        }
      },
      refreshRun,
      stopRun: async (id: string) => {
        try {
          keep(await asPlayer(api.stopRun(id)));
        } catch (error) {
          if (codeOf(error) !== "run_over") throw error;
          await refreshRun(id);
        }
      },
      /** Resolves to whether the answer was right. */
      answer: async (id: string, signal: number, text: string) => {
        try {
          const reply = await asPlayer(api.answer(id, signal, text));
          keep(reply.run);
          return reply.correct;
        } catch (error) {
          // Time ran out, or another tab got there first.
          if (!["run_over", "signal_not_open"].includes(codeOf(error))) throw error;
          await refreshRun(id);
          return true;
        }
      },
      loadRun: (id: string) => asPlayer(api.run(id)),
      loadAudio: (id: string, signal: number, abort: AbortSignal) => asPlayer(api.audio(id, signal, abort)),
    };
  }, [asPlayer, enter, leave]);

  return { session, actions };
}

export type Actions = ReturnType<typeof useSession>["actions"];
