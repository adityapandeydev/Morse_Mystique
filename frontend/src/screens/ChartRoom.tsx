import { useEffect, useState } from "react";
import { NavLink } from "react-router-dom";
import { api, codeOf, messageFor, type Level, type Score } from "../api";
import { clock } from "../format";
import { HarbourChart } from "../scenes/HarbourChart";
import { Button, ButtonLink } from "../ui/Button";
import { Header } from "../ui/Header";
import { vars } from "../vars";
import { weatherOf } from "../weather";

interface Props {
  level: Level;
  levels: Level[];
  callsign: string | null;
}

export function ChartRoom({ level, levels, callsign }: Props) {
  return (
    <div className="ui chart-ui">
      <Header>
        <ButtonLink to="/" className="btn-small">
          Stand a watch
        </ButtonLink>
      </Header>
      <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
        <h1 tabIndex={-1} data-arrive>
          Best watches
        </h1>
        <nav
          className="tabs"
          aria-label="Weather"
          style={vars({ "--i": levels.indexOf(level), "--count": levels.length })}
        >
          {levels.map(({ id }) => (
            <NavLink key={id} to={`/leaderboard/${id}`} replace>
              {weatherOf(id).name}
            </NavLink>
          ))}
        </nav>
      </div>
      <Board key={level.id} level={level} callsign={callsign} />
    </div>
  );
}

type Log = { state: "loading" } | { state: "failed"; code: string } | { state: "ready"; scores: Score[] };

function Board({ level, callsign }: { level: Level; callsign: string | null }) {
  const [log, setLog] = useState<Log>({ state: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [hovered, setHovered] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    api.leaderboard(level.id).then(
      (scores) => current && setLog({ state: "ready", scores }),
      (error) => current && setLog({ state: "failed", code: codeOf(error) }),
    );
    return () => {
      current = false;
    };
  }, [level.id, attempt]);

  const scores = log.state === "ready" ? log.scores : [];
  return (
    <div className="board">
      <HarbourChart scores={scores} you={callsign} hovered={hovered} />
      <div className="log">
        {log.state === "failed" && (
          <div role="alert" className="grid justify-items-start gap-4">
            <p>{messageFor(log.code)}</p>
            <Button onClick={() => setAttempt(attempt + 1)}>Try again</Button>
          </div>
        )}
        {log.state === "ready" && scores.length === 0 && (
          <p className="in text-[19px]">
            Nobody is in the log for this weather yet. The first watch takes the top spot.
          </p>
        )}
        {scores.length > 0 && (
          <table>
            <thead>
              <tr>
                <th scope="col">Rank</th>
                <th scope="col">Callsign</th>
                <th scope="col">Signals</th>
                <th scope="col">Time</th>
              </tr>
            </thead>
            <tbody>
              {scores.map((score, i) => (
                <tr
                  key={score.callsign}
                  data-you={score.callsign === callsign || undefined}
                  onPointerEnter={() => setHovered(score.callsign)}
                  onPointerLeave={() => setHovered(null)}
                >
                  <td>{i + 1}</td>
                  <td>
                    {score.callsign}
                    {score.callsign === callsign && " (you)"}
                  </td>
                  <td>
                    <span className="sr-only">
                      {score.decoded} of {level.signals}
                    </span>
                    <span className="lights" aria-hidden>
                      {Array.from({ length: level.signals }, (_, n) => (
                        <i key={n} data-on={n < score.decoded || undefined} style={vars({ "--n": n })} />
                      ))}
                    </span>
                  </td>
                  <td>{clock(score.elapsedMs)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
