import type { Signal } from "../api";
import { clock } from "../format";
import { Scene, Ship, Wave } from "./parts";
import { vars } from "../vars";

const berths = [
  [150, 762],
  [430, 782],
  [720, 796],
  [1010, 782],
  [1290, 762],
];

/** The harbour at dawn. Ships that were not decoded stay dark. */
export function DawnScene({ signals }: { signals: Signal[] }) {
  return (
    <Scene align="xMidYMax" className="dawn-scene">
      <g className="rays">
        {Array.from({ length: 12 }, (_, i) => (
          <polygon
            key={i}
            points="720,590 640,-900 800,-900"
            fill="#fff6d8"
            opacity=".28"
            transform={`rotate(${i * 30} 720 590)`}
          />
        ))}
      </g>
      <g fill="#fff" opacity=".5">
        <path d="M-40 250c60-34 130-26 170-6 40-40 120-44 160-4 46-14 96-4 120 22H-40z" />
        <path d="M560 170c40-24 90-18 116-2 30-26 88-26 116 2 34-8 60 2 74 14H560z" />
      </g>
      <circle className="sun" cx="720" cy="606" r="112" fill="#ff8a5c" />
      <path d="M0 590c150-50 260-40 400-14 60 10 80 14 130 14z" fill="#5b8ea0" />
      <Wave y={592} height={4} fill="#3f93a1" />
      <path d="M1110 640c50-60 250-70 340-30v60h-360z" fill="#3b5b66" />
      <g transform="translate(1250 386) scale(.4)">
        <path d="M0 60h100l44 520H-44z" fill="#fff4ea" />
        <path d="M-12 170l138-24 7 76-153 24zM-30 350l164-24 6 80-178 24z" fill="#ff6a4d" />
        <path d="M68 60h32l44 520H92z" fill="#3a1f4a" opacity=".22" />
        <rect x="-18" y="46" width="136" height="16" fill="#2a4a5a" />
        <rect x="18" y="-10" width="64" height="56" fill="#bfe0e0" />
        <path d="M8-8C14-50 34-60 50-62c16 2 36 12 42 54z" fill="#ff6a4d" />
      </g>
      <Wave y={650} height={7} fill="#2f7f8f" back />
      {signals.map((signal, i) => (
        <g key={i} className="sail" style={vars({ "--n": 4 - i })}>
          <g className="ship" data-state={signal.state} transform={`translate(${berths[i].join(" ")})`}>
            <g transform="scale(1.05)">
              <Ship hull="#123f4c" n={i} />
            </g>
            <g className="ship-label">
              <text y="42">{signal.answer}</text>
              <text y="66">{signal.state === "solved" ? clock(signal.splitMs ?? 0) : "missed"}</text>
            </g>
          </g>
        </g>
      ))}
    </Scene>
  );
}
