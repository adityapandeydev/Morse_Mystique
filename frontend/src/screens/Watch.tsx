import { useEffect, useRef, useState } from "react";
import type { Level, Run } from "../api";
import { clock, word } from "../format";
import { WatchScene } from "../scenes/WatchScene";
import type { Actions } from "../session";
import { TextButton } from "../ui/Button";
import { Header } from "../ui/Header";
import { Desk } from "./Desk";
import { FinishEarly } from "./FinishEarly";

interface Props {
  run: Run;
  level: Level;
  leaving: boolean;
  actions: Actions;
}

/** The time by the server's clock, updated a few times a second. */
function useServerTime(skewMs: number) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, []);
  return now + skewMs;
}

export function Watch({ run, level, leaving, actions }: Props) {
  const stage = useRef<HTMLDivElement>(null);
  const [confirming, setConfirming] = useState(false);
  const now = useServerTime(run.clockSkewMs);
  const leftMs = Math.max(0, Date.parse(run.deadline) - now);
  const timeUp = leftMs === 0;

  const solved = run.signals.filter((s) => s.state === "solved").length;
  const signal = solved + 1;
  const latest = run.signals[solved - 1];

  // Only the server ends a watch, so at zero keep asking until it has.
  const { refreshRun } = actions;
  useEffect(() => {
    if (!timeUp || leaving) return;
    const ask = () => refreshRun(run.id).catch(() => {});
    ask();
    const timer = setInterval(ask, 2000);
    return () => clearInterval(timer);
  }, [timeUp, leaving, refreshRun, run.id]);

  return (
    <div ref={stage} className="contents">
      <WatchScene signals={run.signals} level={run.level} />
      <div className="ui">
        <Header>
          <TextButton onClick={() => setConfirming(true)}>Finish early</TextButton>
        </Header>
        <div className="watch-clock" role="timer" aria-label="Time left" data-low={leftMs < 60_000 || undefined}>
          {clock(leftMs + 999)}
        </div>
      </div>
      <p role="status" className="sr-only">
        {latest && `Ship ${word(solved)} said ${latest.answer}. `}
        Ship {word(signal)} is signalling.
      </p>
      <Desk key={signal} run={run} level={level} signal={signal} stage={stage} actions={actions} />
      {confirming && !leaving && (
        <FinishEarly
          solved={solved}
          total={run.signals.length}
          timeMs={now - Date.parse(run.startedAt) + run.mistakes * level.mistakePenaltyMs}
          onEnd={() => actions.stopRun(run.id)}
          onClose={() => setConfirming(false)}
        />
      )}
    </div>
  );
}
