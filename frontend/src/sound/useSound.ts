import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { codeOf } from "../api";
import { play, wakeAudio, type Sound } from "./sound";

/** idle ──▶ loading ──▶ playing ──▶ idle, or failed from loading. */
export type Playback =
  { state: "idle" } | { state: "loading" } | { state: "playing" } | { state: "failed"; code: string };

/**
 * Plays one sound at a time. While it plays, `stage` carries a --played custom
 * property (0 to 1) and, when the tone sounds, a data-lit attribute. They are
 * set outside React because they change many times a second.
 */
export function useSound(load: (abort: AbortSignal) => Promise<Sound>, stage: RefObject<HTMLElement | null>) {
  const [playback, setPlayback] = useState<Playback>({ state: "idle" });
  const current = useRef<AbortController>(null);

  const stop = useCallback(() => {
    current.current?.abort();
    current.current = null;
  }, []);

  useEffect(() => stop, [stop]);

  const toggle = async () => {
    if (current.current) {
      stop();
      return setPlayback({ state: "idle" });
    }
    const playing = new AbortController();
    current.current = playing;
    const { signal } = playing;
    const element = stage.current;
    wakeAudio(); // before the first await, while the tap still counts
    setPlayback({ state: "loading" });
    let end: Playback = { state: "idle" };
    try {
      const sound = await load(signal);
      if (signal.aborted) return;
      setPlayback({ state: "playing" });
      await play(sound, signal, (progress, lit) => {
        element?.style.setProperty("--played", String(progress));
        element?.toggleAttribute("data-lit", lit);
      });
    } catch (error) {
      end = { state: "failed", code: codeOf(error) };
    } finally {
      element?.removeAttribute("data-lit");
      if (!signal.aborted) {
        current.current = null;
        setPlayback(end);
      }
    }
  };

  return { playback, toggle };
}
