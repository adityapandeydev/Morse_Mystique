import type { Signal } from "../api";
import { clock, word } from "../format";
import { Scene, Ship, Stars, Wave } from "./parts";
import { vars } from "../vars";

/** Where each ship lies at anchor: x, y and size. */
const berths = [
  [150, 462, 0.78],
  [420, 444, 0.7],
  [720, 436, 0.7],
  [1020, 444, 0.7],
  [1290, 462, 0.78],
];
const lamp = { x: 720, y: 740 };
const near = { y: 490, scale: 1.12 }; // the ship that is signalling comes closer

const swells = ["#115059", "#0f4650", "#0d3e48", "#0b3640", "#092d36"];
const posts = [60, 220, 380, 1060, 1220, 1380];

function labelOf(signal: Signal, i: number) {
  if (signal.state === "solved") return [signal.answer, clock(signal.splitMs ?? 0)];
  return [`Ship ${word(i + 1)}`, "waiting"];
}

/** The lantern gallery at night. The beam follows the ship that is signalling. */
export function WatchScene({ signals, level }: { signals: Signal[]; level: string }) {
  const open = Math.max(
    0,
    signals.findIndex((s) => s.state === "open"),
  );
  const offset = berths[open][0] - lamp.x;
  const angle = (Math.atan2(offset, lamp.y - near.y) * 180) / Math.PI;
  const reach = Math.max(1, Math.hypot(offset, lamp.y - near.y) / 380); // the outer ships are further away

  return (
    <Scene align="xMidYMid" className="watch-scene">
      <defs>
        <linearGradient id="beam" x1="0" y1="1" x2="0" y2="0">
          <stop stopColor="#fff2b3" stopOpacity=".75" />
          <stop offset="1" stopColor="#fff2b3" stopOpacity="0" />
        </linearGradient>
      </defs>
      <Stars count={90} height={380} seed={77} />
      <path d="M1163 146a46 46 0 1 1-55 62 42 42 0 0 0 55-62z" fill="#e9f6f2" />
      <path d="M0 396c120-30 210-26 300-10s120 6 200 14H0z" fill="#17535c" />
      <rect y="398" width="1440" height="520" fill="#0f4650" />
      <g className="sea" data-level={level}>
        {swells.map((fill, i) => (
          <Wave key={fill} y={430 + i * 46} height={4 + i * 1.6} fill={fill} back={i % 2 === 1} />
        ))}

        <g className="beam" style={vars({ "--angle": `${angle}deg`, "--reach": reach })}>
          <g className="beam-search">
            <polygon points="720,760 596,190 844,190" fill="url(#beam)" />
          </g>
        </g>

        <g className="fleet" style={vars({ "--offset": `${offset}px` })}>
          {signals.map((signal, i) => {
            const [x, y, scale] = berths[i];
            const isOpen = signal.state === "open";
            return (
              <g
                key={i}
                className="ship"
                data-state={signal.state}
                style={{ transform: `translate(${x}px, ${isOpen ? near.y : y}px)` }}
              >
                <g className="ship-size" style={{ transform: `scale(${isOpen ? near.scale : scale})` }}>
                  <Ship n={i} />
                </g>
                <g className="ship-label">
                  {labelOf(signal, i).map((line, k) => (
                    <text key={k} y={42 + k * 24}>
                      {line}
                    </text>
                  ))}
                </g>
              </g>
            );
          })}
        </g>
      </g>

      <path d="M0 650c400-56 1040-56 1440 0v270H0z" fill="#2b1218" />
      <path d="M0 650c400-56 1040-56 1440 0v14c-400-56-1040-56-1440 0z" fill="#ff6a4d" />
      <path d="M0 590c400-56 1040-56 1440 0" fill="none" stroke="#2b1218" strokeWidth="7" />
      {posts.map((x) => (
        <path key={x} d={`M${x} ${590 - 168 * (x / 1440) * (1 - x / 1440)}v70`} stroke="#2b1218" strokeWidth="7" />
      ))}
    </Scene>
  );
}
