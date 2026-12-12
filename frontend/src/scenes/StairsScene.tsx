import { Scene, Stars } from "./parts";
import { vars } from "../vars";

const brick = "#6b3038";

function Landing({ y, left }: { y: number; left: boolean }) {
  return <rect x={left ? 654 : 1010} y={y} width={left ? 286 : 256} height="16" fill={brick} />;
}

function Flight({ from, to }: { from: [number, number]; to: [number, number] }) {
  const steps = 14;
  const run = (to[0] - from[0]) / steps;
  const rise = (to[1] - from[1]) / steps;
  return (
    <>
      <path d={`M${from[0]} ${from[1] + 14}L${to[0]} ${to[1] + 14}`} stroke={brick} strokeWidth="10" />
      {Array.from({ length: steps }, (_, i) => (
        <rect
          key={i}
          x={Math.min(from[0] + run * i, from[0] + run * (i + 1)) - 3}
          y={from[1] + rise * (i + 1)}
          width={Math.abs(run) + 6}
          height="9"
          fill="#a34f55"
        />
      ))}
    </>
  );
}

function PortHole({ x, y }: { x: number; y: number }) {
  return (
    <>
      <rect x={x - 34} y={y - 70} width="68" height="92" rx="34" fill="#152b4d" stroke="#a34f55" strokeWidth="9" />
      <circle cx={x + 10} cy={y - 38} r="9" fill="#fff2b3" />
    </>
  );
}

function Note({ x, y, lines }: { x: number; y: number; lines: string[] }) {
  return lines.map((line, i) => (
    <text key={line} x={x} y={y + i * 26}>
      {line}
    </text>
  ));
}

/** Inside the tower. The keeper climbs one landing for each step in weather. */
export function StairsScene({ landing }: { landing: number }) {
  return (
    <Scene align="xMaxYMid" className="stairs-scene">
      <Stars count={60} height={900} seed={131} />
      <g className="stairs-tower">
        <path d="M630-20h660l50 940H580z" fill="#ff6a4d" />
        <path d="M1230-20h60l50 940h-80z" fill="#b63f36" />
        <path d="M668-20h584l36 940H632z" fill="#ffe3d3" />
        <path d="M1130-20h122l36 940h-120z" fill="#f6c6b4" />
        <PortHole x={1200} y={424} />
        <PortHole x={716} y={400} />

        <Flight from={[905, 858]} to={[1150, 712]} />
        <Landing y={700} left={false} />
        <Flight from={[1035, 700]} to={[800, 512]} />
        <Landing y={500} left />
        <Flight from={[905, 500]} to={[1150, 312]} />
        <Landing y={300} left={false} />
        <Flight from={[1035, 300]} to={[800, 112]} />
        <Landing y={100} left />
        <rect x="634" y="858" width="654" height="60" fill={brick} />

        <Note x={664} y={664} lines={["Ships signal in order.", "Decode one to", "hear the next."]} />
        <Note x={1040} y={562} lines={["Replay any signal", "as often as you need."]} />
        <Note x={664} y={240} lines={["Every wrong reply", "adds ten seconds", "to your time."]} />
        <Note x={1000} y={160} lines={["Stop early or run out of", "time: your ships still count."]} />

        <g className="keeper" style={vars({ "--landing": landing })}>
          <circle className="lantern-glow" cx="30" cy="-34" r="38" fill="#ffd75e" />
          <path d="M-18 0l5-50c2-18 24-18 26 0l5 50z" fill="#1f3a63" />
          <path d="M0-64c14 0 13 10 12 14l6 50H4z" fill="#152b4d" />
          <circle cx="0" cy="-72" r="13" fill="#c98a6b" />
          <path d="M-17-74c2-20 32-20 34 0z" fill="#ffd75e" />
          <path d="M8-44l18-2" stroke="#1f3a63" strokeWidth="8" strokeLinecap="round" />
          <rect x="23" y="-45" width="14" height="21" rx="3" fill="#ffd75e" stroke="#43202a" strokeWidth="3" />
        </g>
      </g>
    </Scene>
  );
}
