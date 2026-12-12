import { useEffect, useRef, useState, type ReactNode } from "react";
import { floorOf, keyOf, titleOf, type Screen } from "./route";

interface View {
  at: Screen;
  /** The screen the camera is moving away from, while it moves. */
  from: Screen | null;
}

/**
 * The lighthouse. Each screen is a floor, and changing screen moves the camera
 * up or down to it. The floor being left stays as it was until it is out of
 * sight.
 */
export function Tower({ screen, render }: { screen: Screen; render: (screen: Screen, leaving: boolean) => ReactNode }) {
  const [view, setView] = useState<View>({ at: screen, from: null });
  if (view.at !== screen) {
    const moved = keyOf(view.at) !== keyOf(screen);
    const opening = view.at.name === "checking"; // the first screen has nothing to move away from
    setView({ at: screen, from: !moved ? view.from : opening ? null : view.at });
  }

  const here = useRef<HTMLElement>(null);
  const opened = useRef(false);
  const key = keyOf(view.at);
  const { name } = view.at;
  useEffect(() => {
    document.title = titleOf[name];
    if (name === "checking") return;
    // Focus moves along with the camera, but not when the page first opens.
    if (opened.current) here.current?.querySelector<HTMLElement>("[data-arrive]")?.focus({ preventScroll: true });
    opened.current = true;
  }, [key, name]);

  const { at, from } = view;
  const way = from && (floorOf[at.name] >= floorOf[from.name] ? "up" : "down");

  return (
    <main className="tower" data-screen={at.name}>
      {(from ? [from, at] : [at]).map((shown) => {
        const leaving = shown === from;
        return (
          <section
            key={keyOf(shown)}
            ref={leaving ? undefined : here}
            className="floor"
            data-move={way ? `${leaving ? "leave" : "enter"}-${way}` : undefined}
            inert={leaving}
            onAnimationEnd={(event) => {
              if (leaving && event.target === event.currentTarget) setView({ at, from: null });
            }}
          >
            {render(shown, leaving)}
          </section>
        );
      })}
    </main>
  );
}
