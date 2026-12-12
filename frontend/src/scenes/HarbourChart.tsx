import type { Score } from "../api";
import { vars } from "../vars";

const harbour = { x: 60, y: 640 };
const rings = [1, 3, 5, 10];
const reach = (rank: number) => 130 + (rank - 1) * 50;

/** In radians, by rank. Spread so that even 16-letter names don't collide. */
const bearings = [1.2, 0.25, 0.85, 0.5, 1.15, 0.12, 0.7, 0.4, 1.05, 0.65];

/** The top ten by rank: the better the watch, the closer the boat is to the light. */
export function HarbourChart({
  scores,
  you,
  hovered,
}: {
  scores: Score[];
  you: string | null;
  hovered: string | null;
}) {
  return (
    <svg
      className="h-full w-full overflow-visible"
      viewBox="0 0 760 700"
      preserveAspectRatio="xMinYMin meet"
      aria-hidden
    >
      <defs>
        <clipPath id="water">
          <path d="M60 640V30a610 610 0 01610 610z" />
        </clipPath>
      </defs>
      <path d="M60 640V30a610 610 0 01610 610z" fill="#0e3f48" />
      <path d="M60 640V310a330 330 0 01330 330z" fill="#12505a" />
      <g clipPath="url(#water)">
        <path className="radar" d="M60 640L60 30A610 610 0 01218 51z" fill="#fff2b3" opacity=".15" />
      </g>
      {rings.map((rank, i) => {
        const r = reach(rank);
        return (
          <g key={rank}>
            <path
              className="ring"
              style={vars({ "--n": i })}
              d={`M60 ${640 - r}A${r} ${r} 0 01${60 + r} 640`}
              fill="none"
              stroke="#5aa3a3"
              strokeWidth="1.5"
            />
            <text className="chart-text" x={60 + r} y="666" textAnchor="middle">
              {rank}
            </text>
          </g>
        );
      })}
      <text className="chart-text" x="60" y="694">
        The closer to the light, the better the watch.
      </text>
      <path d="M24 640h52l-8-66H32z" fill="#e9f6f2" />
      <path d="M28 606h44l2 16H26z" fill="#ff6a4d" />
      <rect x="36" y="552" width="28" height="22" fill="#fff2b3" />
      <path d="M32 552l18-18 18 18z" fill="#ff6a4d" />

      {scores.slice(0, bearings.length).map(({ callsign }, i) => {
        const r = reach(i + 1);
        const a = bearings[i];
        return (
          <g key={callsign} transform={`translate(${harbour.x + r * Math.cos(a)} ${harbour.y - r * Math.sin(a)})`}>
            <g className="boat" style={vars({ "--n": i })}>
              <g className="boat-size" data-hovered={hovered === callsign || undefined}>
                <path d="M-17 0h34l-7 11H-10z" fill={callsign === you ? "#ff6a4d" : "#e9f6f2"} />
                <path d="M-1-3V-28L15-3z" fill="#fff2b3" />
                <path d="M-4-3v-18L-14-3z" fill="#e9f6f2" />
                <text className="chart-text boat-name" x="24" y="6">
                  {callsign}
                </text>
                <text className="chart-text boat-rank" x="24" y="6">
                  {i + 1}
                </text>
              </g>
            </g>
          </g>
        );
      })}
    </svg>
  );
}
