import { useState, type FormEvent, type RefObject } from "react";
import { codeOf, messageFor, type Level, type Run } from "../api";
import { clock, word } from "../format";
import type { Actions } from "../session";
import { decode } from "../sound/sound";
import { useSound } from "../sound/useSound";
import { Button } from "../ui/Button";
import { weatherOf } from "../weather";

type Reply =
  | { state: "ready" }
  | { state: "sending" }
  // Counting tries makes the field shake again after a second wrong reply.
  | { state: "wrong"; tries: number }
  | { state: "failed"; code: string };

interface Props {
  run: Run;
  level: Level;
  signal: number;
  /** The element that shows the light of the signal being played. */
  stage: RefObject<HTMLDivElement | null>;
  actions: Actions;
}

/** Where one ship's signal is played and answered. Each ship gets a new desk. */
export function Desk({ run, level, signal, stage, actions }: Props) {
  const [text, setText] = useState("");
  const [reply, setReply] = useState<Reply>({ state: "ready" });
  const { playback, toggle } = useSound(async (abort) => decode(await actions.loadAudio(run.id, signal, abort)), stage);
  const busy = playback.state === "loading" || playback.state === "playing";

  const send = async (event: FormEvent) => {
    event.preventDefault();
    if (reply.state === "sending" || !text.trim()) return;
    setReply({ state: "sending" });
    try {
      const correct = await actions.answer(run.id, signal, text);
      if (!correct) setReply({ state: "wrong", tries: run.mistakes + 1 });
    } catch (error) {
      setReply({ state: "failed", code: codeOf(error) });
    }
  };

  const problem =
    reply.state === "wrong"
      ? `Not quite. ${level.mistakePenaltyMs / 1000} seconds added.`
      : reply.state === "failed"
        ? messageFor(reply.code)
        : playback.state === "failed"
          ? messageFor(playback.code)
          : null;
  const penaltyMs = run.mistakes * level.mistakePenaltyMs;

  return (
    <div className="desk" data-playing={playback.state === "playing" || undefined}>
      <button
        type="button"
        className="lamp"
        data-arrive
        autoFocus={signal > 1} // the first desk gets focus when the camera arrives
        aria-label={busy ? "Stop the signal" : "Play the signal"}
        aria-busy={playback.state === "loading"}
        onClick={toggle}
      >
        <svg viewBox="0 0 24 24" aria-hidden>
          <path d={busy ? "M6 5h12v14H6z" : "M7 3l14 9-14 9z"} />
        </svg>
      </button>
      <div className="grid gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
          <h1 className="desk-title">Ship {word(signal)} is signalling</h1>
          <p role="alert" className="font-semibold text-lamp empty:hidden">
            {problem}
          </p>
          {!problem && (
            <p className="max-sm:hidden">
              {weatherOf(level.id).name}, {level.wpm} words a minute
              {penaltyMs > 0 && `, ${clock(penaltyMs)} added`}
            </p>
          )}
        </div>
        <div className="played" aria-hidden>
          <i />
        </div>
      </div>
      <form className="reply" onSubmit={send}>
        <input
          key={reply.state === "wrong" ? reply.tries : 0}
          data-wrong={reply.state === "wrong" || undefined}
          autoFocus={reply.state === "wrong"}
          onFocus={(event) => event.target.select()}
          aria-label="Your reply"
          placeholder="Type the message"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={40}
          readOnly={reply.state === "sending"}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        <Button type="submit" aria-busy={reply.state === "sending"}>
          Send reply
        </Button>
      </form>
    </div>
  );
}
