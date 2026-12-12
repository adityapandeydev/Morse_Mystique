import { useEffect, useState } from "react";
import { codeOf, messageFor, type Level, type Run } from "../api";
import { capital, clock, word } from "../format";
import { DawnScene } from "../scenes/DawnScene";
import type { Actions } from "../session";
import { ButtonLink, TextLink } from "../ui/Button";
import { vars } from "../vars";
import { weatherOf } from "../weather";

interface Props {
  id: string;
  /** Null when the page was opened from a link and the run has to be fetched. */
  run: Run | null;
  levels: Level[];
  actions: Actions;
}

type Fetched = { state: "loading" } | { state: "failed"; code: string } | { state: "ready"; run: Run };

export function Dawn({ id, run, levels, actions }: Props) {
  const [fetched, setFetched] = useState<Fetched>({ state: "loading" });
  const { loadRun } = actions;
  const known = run !== null;

  useEffect(() => {
    if (known) return;
    let current = true;
    loadRun(id).then(
      (loaded) => current && setFetched({ state: "ready", run: loaded }),
      (error) => current && setFetched({ state: "failed", code: codeOf(error) }),
    );
    return () => {
      current = false;
    };
  }, [known, id, loadRun]);

  const shown = run ?? (fetched.state === "ready" ? fetched.run : null);
  if (shown) return <Result run={shown} level={levels.find((l) => l.id === shown.level)} />;
  return (
    <>
      <DawnScene signals={[]} />
      {fetched.state === "failed" && (
        <div className="ui dawn-ui">
          <h1 className="in" tabIndex={-1} data-arrive>
            {fetched.code === "not_found" ? "That watch isn't in your log." : messageFor(fetched.code)}
          </h1>
          <div>
            <ButtonLink to="/stairs">Stand a watch</ButtonLink>
          </div>
        </div>
      )}
    </>
  );
}

function headline(run: Run, solved: number) {
  const total = word(run.signals.length);
  if (run.status === "completed") return `All ${total} ships made harbour.`;
  return `${capital(word(solved))} of the ${total} ships made harbour.`;
}

function summary(run: Run, level?: Level) {
  const name = weatherOf(run.level).name;
  const leftMs = run.endedAt ? Date.parse(run.deadline) - Date.parse(run.endedAt) : 0;
  const ending = run.status === "expired" ? "The sun beat you to it" : `${clock(leftMs)} left on the clock`;
  const penalty = clock(run.mistakes * (level?.mistakePenaltyMs ?? 0));
  const replies = run.mistakes === 1 ? "a wrong reply" : `${run.mistakes} wrong replies`;
  return `${name} weather. ${ending}${run.mistakes > 0 ? `, and ${penalty} added for ${replies}` : ""}.`;
}

function Result({ run, level }: { run: Run; level?: Level }) {
  const solved = run.signals.filter((s) => s.state === "solved").length;

  return (
    <>
      <DawnScene signals={run.signals} />
      <div className="ui dawn-ui">
        <h1 className="in" tabIndex={-1} data-arrive>
          {headline(run, solved)}
        </h1>
        <p className="dawn-time in" style={vars({ "--n": 2 })}>
          <span className="sr-only">Your time: </span>
          {clock(run.elapsedMs)}
        </p>
        <p className="in text-[19px] font-semibold" style={vars({ "--n": 4 })}>
          {summary(run, level)}
        </p>
        <div className="in flex flex-wrap items-center justify-center gap-x-7 gap-y-3" style={vars({ "--n": 5 })}>
          <ButtonLink to="/stairs">Stand another watch</ButtonLink>
          <TextLink to={`/leaderboard/${run.level}`}>See the best watches</TextLink>
        </div>
        {/* The wide layout writes these under the ships instead. */}
        <ol className="dawn-log">
          {run.signals.map((signal, i) => (
            <li key={i}>
              <b>{signal.answer}</b>
              <span>{signal.state === "solved" ? clock(signal.splitMs ?? 0) : "missed"}</span>
            </li>
          ))}
        </ol>
      </div>
    </>
  );
}
