import { useEffect, useRef, useState } from "react";
import { codeOf, messageFor } from "../api";
import { capital, clock, word } from "../format";
import { Button, TextButton } from "../ui/Button";
import { vars } from "../vars";

type Choice = { state: "asking" } | { state: "ending" } | { state: "failed"; code: string };

interface Props {
  solved: number;
  total: number;
  timeMs: number;
  onEnd: () => Promise<void>;
  onClose: () => void;
}

// Each slat is as wide as the round lamp at its height.
const slats = Array.from({ length: 8 }, (_, i) => {
  const y = 12 + i * 23;
  return { y, half: Math.sqrt(96 ** 2 - (y + 9 - 100) ** 2) };
});

/** The lamp's shutters close while you decide. */
export function FinishEarly({ solved, total, timeMs, onEnd, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const keep = useRef<HTMLButtonElement>(null);
  const [choice, setChoice] = useState<Choice>({ state: "asking" });

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
    keep.current?.focus();
  }, []);

  const end = async () => {
    if (choice.state === "ending") return;
    setChoice({ state: "ending" });
    try {
      await onEnd();
    } catch (error) {
      setChoice({ state: "failed", code: codeOf(error) });
    }
  };

  return (
    <dialog ref={dialog} className="shutters" aria-labelledby="finish-title" onClose={onClose}>
      <div className="m-auto grid max-w-[680px] justify-items-center gap-4 p-6 text-center">
        <svg className="mb-2 overflow-visible w-[min(300px,60vw,34vh)]" viewBox="0 0 240 200" aria-hidden>
          <circle cx="120" cy="100" r="98" fill="#fff2b3" />
          {slats.map(({ y, half }, i) => (
            <rect
              key={y}
              className="slat"
              style={vars({ "--n": i })}
              x={120 - half}
              y={y}
              width={half * 2}
              height="19"
              rx="3"
              fill="#7c2c1d"
            />
          ))}
          <circle cx="120" cy="100" r="98" fill="none" stroke="#d8573d" strokeWidth="14" />
        </svg>
        <h1 id="finish-title">Put the light out now?</h1>
        <p className="max-w-[42ch] text-[19px]">
          {capital(word(solved))} of the {word(total)} ships {solved === 1 ? "is" : "are"} in. Your time locks at{" "}
          {clock(timeMs)}, and you can't come back to this watch.
        </p>
        <p role="alert" className="notice empty:hidden">
          {choice.state === "failed" && messageFor(choice.code)}
        </p>
        <div className="mt-2 flex flex-wrap items-center justify-center gap-7">
          <Button onClick={end} aria-busy={choice.state === "ending"}>
            End my watch
          </Button>
          <TextButton ref={keep} onClick={() => dialog.current?.close()}>
            Keep the light on
          </TextButton>
        </div>
      </div>
    </dialog>
  );
}
