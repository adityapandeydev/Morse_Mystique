/** The level ids are the server's. Their names and weather are in weather.ts. */
export interface Level {
  id: string;
  wpm: number;
  limitSeconds: number;
  signals: number;
  mistakePenaltyMs: number;
}

export type SignalState = "solved" | "open" | "locked" | "missed";

export interface Signal {
  state: SignalState;
  answer?: string;
  splitMs?: number;
}

export interface Run {
  id: string;
  level: string;
  status: "active" | "completed" | "stopped" | "expired";
  signals: Signal[];
  mistakes: number;
  startedAt: string;
  deadline: string;
  endedAt: string | null;
  elapsedMs: number;
  /** How far the server's clock is ahead of this browser's. */
  clockSkewMs: number;
}

type RunReply = Omit<Run, "clockSkewMs"> & { serverTime: string };

export interface Player {
  callsign: string;
  /** The run in progress, or the last one finished on this page. */
  run: Run | null;
}

export interface Score {
  callsign: string;
  decoded: number;
  elapsedMs: number;
  endedAt: string;
}

export class ApiError extends Error {
  readonly code: string;

  constructor(code: string) {
    super(code);
    this.code = code;
  }
}

export const codeOf = (error: unknown) => (error instanceof ApiError ? error.code : "internal");

const messages: Record<string, string> = {
  bad_callsign: "Use 3 to 16 letters, numbers, dashes or underscores for your callsign.",
  bad_password: "Use a password of 8 to 72 characters.",
  callsign_taken: "That callsign is taken. Try another.",
  wrong_credentials: "That callsign and password don't match.",
  too_many_requests: "That's a lot of tries. Wait a few seconds and go again.",
  offline: "We can't reach the server. Check your connection and try again.",
};

export const messageFor = (code: string) => messages[code] ?? "Something went wrong on our side. Try again.";

async function send(method: string, path: string, body?: unknown, signal?: AbortSignal) {
  let reply: Response;
  try {
    reply = await fetch(`/api${path}`, {
      method,
      signal,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new ApiError("offline");
  }
  if (!reply.ok) {
    const { error } = await reply.json().catch(() => ({ error: "offline" }));
    throw new ApiError(error);
  }
  return reply;
}

const json = async <T>(method: string, path: string, body?: unknown): Promise<T> =>
  (await send(method, path, body)).json();

function readRun({ serverTime, ...run }: RunReply): Run {
  return { ...run, clockSkewMs: Date.parse(serverTime) - Date.now() };
}

const readPlayer = (reply: { callsign: string; run: RunReply | null }): Player => ({
  callsign: reply.callsign,
  run: reply.run && readRun(reply.run),
});

export const api = {
  levels: () => json<Level[]>("GET", "/levels"),
  leaderboard: (level: string) => json<Score[]>("GET", `/levels/${level}/leaderboard`),

  session: async () => readPlayer(await json("GET", "/session")),
  signIn: async (callsign: string, password: string) =>
    readPlayer(await json("POST", "/session", { callsign, password })),
  signUp: async (callsign: string, password: string) =>
    readPlayer(await json("POST", "/players", { callsign, password })),
  signOut: () => send("DELETE", "/session"),

  startRun: async (level: string) => readRun(await json("POST", "/runs", { level })),
  run: async (id: string) => readRun(await json("GET", `/runs/${encodeURIComponent(id)}`)),
  stopRun: async (id: string) => readRun(await json("POST", `/runs/${id}/stop`)),
  answer: async (id: string, signal: number, text: string) => {
    const reply = await json<{ correct: boolean; run: RunReply }>("POST", `/runs/${id}/answers`, { signal, text });
    return { correct: reply.correct, run: readRun(reply.run) };
  },
  audio: async (id: string, signal: number, abort: AbortSignal) =>
    (await send("GET", `/runs/${id}/signals/${signal}/audio`, undefined, abort)).arrayBuffer(),
};
