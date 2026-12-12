import type { ReactNode } from "react";
import { Link } from "react-router-dom";

export function Header({ children }: { children?: ReactNode }) {
  return (
    <header className="flex items-center justify-between gap-6">
      <Link to="/" className="mark" aria-label="Morse Mystique, home">
        <svg viewBox="0 0 30 30" aria-hidden>
          <path className="mark-beam" d="M15 11L-6 3v16z" fill="#fff2b3" opacity=".8" />
          <path d="M11 13h8l2 17H9z" fill="currentColor" />
          <rect x="11" y="7" width="8" height="6" fill="#fff2b3" />
          <path d="M10 7l5-5 5 5z" fill="#ff6a4d" />
        </svg>
        <span>Morse Mystique</span>
      </Link>
      <div className="flex items-center gap-6">{children}</div>
    </header>
  );
}
