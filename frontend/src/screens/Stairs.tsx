import { useRef, useState } from "react";
import { codeOf, messageFor, type Level } from "../api";
import { StairsScene } from "../scenes/StairsScene";
import type { Actions } from "../session";
import { soundCheck } from "../sound/sound";
import { useSound } from "../sound/useSound";
import { Button, TextButton, TextLink } from "../ui/Button";
import { Header } from "../ui/Header";
import { vars } from "../vars";
import { weatherOf } from "../weather";

type Departure = { state: "ready" } | { state: "starting" } | { state: "failed"; code: string };

interface Props {
  callsign: string;
  levels: Level[];
  lastLevel: string;
  actions: Actions;
}

export function Stairs({ callsign, levels, lastLevel, actions }: Props) {
  const [picked, setPicked] = useState(lastLevel);
  const [departure, setDeparture] = useState<Departure>({ state: "ready" });
  const stage = useRef<HTMLDivElement>(null);
  const { playback, toggle } = useSound(soundCheck, stage);

  const start = async () => {
    if (departure.state === "starting") return;
    setDeparture({ state: "starting" });
    try {
      await actions.startRun(picked);
    } catch (error) {
      setDeparture({ state: "failed", code: codeOf(error) });
    }
  };

  return (
    <div ref={stage} className="contents">
      <StairsScene landing={levels.findIndex((l) => l.id === picked)} />
      <div className="ui">
        <Header>
          <div className="sign">
            <TextLink to="/leaderboard">Best watches</TextLink>
            <TextButton onClick={actions.signOut}>Sign out</TextButton>
          </div>
        </Header>
        <div className="stairs-panel">
          <h1 className="in" tabIndex={-1} data-arrive>
            Pick your weather
          </h1>
          <p className="in" style={vars({ "--n": 1 })}>
            You're on duty, {callsign}. Your clock starts at the top of the stairs. Stand as many watches as you like:
            only your best one counts.
          </p>
          <fieldset className="grid gap-2.5">
            <legend className="sr-only">Weather</legend>
            {levels.map((level, i) => (
              <label key={level.id} className="plate in" style={vars({ "--n": 2 + i })}>
                <input
                  type="radio"
                  name="level"
                  value={level.id}
                  checked={picked === level.id}
                  onChange={() => setPicked(level.id)}
                />
                <span className="font-display text-2xl leading-none">{weatherOf(level.id).name}</span>
                <span className="justify-self-end text-right text-[15px] leading-snug">
                  {weatherOf(level.id).about}
                  <br />
                  {level.wpm} words a minute, {level.limitSeconds / 60} minutes
                </span>
              </label>
            ))}
          </fieldset>
          <p role="alert" className="notice empty:hidden">
            {departure.state === "failed" && messageFor(departure.code)}
          </p>
          <div className="in flex flex-wrap items-center gap-x-7 gap-y-3" style={vars({ "--n": 5 })}>
            <Button onClick={start} aria-busy={departure.state === "starting"}>
              Start my watch
            </Button>
            <TextButton onClick={toggle}>{playback.state === "playing" ? "Stop the test" : "Test my sound"}</TextButton>
          </div>
          {/* The wide layout writes these on the walls of the tower instead. */}
          <ul className="stairs-rules">
            <li>Ships signal in order. Decode one to hear the next.</li>
            <li>Replay any signal as often as you need.</li>
            <li>Every wrong reply adds ten seconds to your time.</li>
            <li>Stop early or run out of time and your ships still count.</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
