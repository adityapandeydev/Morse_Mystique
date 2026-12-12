import type { ReactNode } from "react";
import { vars } from "../vars";

export function Scene({ align, className = "", children }: { align: string; className?: string; children: ReactNode }) {
  return (
    <svg className={`scene ${className}`} viewBox="0 0 1440 900" preserveAspectRatio={`${align} slice`} aria-hidden>
      {children}
    </svg>
  );
}

/** The same seed always scatters the same stars. */
export function Stars({ count, height, seed }: { count: number; height: number; seed: number }) {
  let state = seed;
  const next = () => (state = (state * 16807) % 2147483647) / 2147483647;
  return Array.from({ length: count }, (_, i) => (
    <circle
      key={i}
      className="star"
      style={vars({ "--n": i % 17 })}
      cx={Math.round(next() * 1440)}
      cy={Math.round(next() * height)}
      r={(next() * 1.6 + 0.7).toFixed(1)}
      fill="#fff"
    />
  ));
}

export function Wave({ y, height, fill, back = false }: { y: number; height: number; fill: string; back?: boolean }) {
  const crests = `q30 ${-height} 60 0t60 0`.repeat(15);
  return <path className={back ? "wave wave-back" : "wave"} d={`M-20 ${y}${crests}V920H-20z`} fill={fill} />;
}

/** A ship at 0,0 with her waterline at the origin. */
export function Ship({ hull = "#12333b", n = 0 }: { hull?: string; n?: number }) {
  return (
    <g className="bob" style={vars({ "--n": n })}>
      <circle className="halo" cx="12" cy="-104" r="46" fill="#fff2b3" />
      <g className="ship-top">
        <path d="M-40-34h66v-22h-14v-26h-30v26h-22z" fill="#e9f6f2" />
        <path d="M2-82h10v26h14v22H2z" fill="#b9d2cf" />
        <rect x="30" y="-70" width="20" height="38" fill="#ff6a4d" />
        <rect x="30" y="-70" width="20" height="10" fill="#12333b" />
      </g>
      <path d="M12-82V-104" stroke="#e9f6f2" strokeWidth="3" />
      <g className="ship-lights" fill="#ffd75e">
        <rect x="-30" y="-50" width="9" height="9" />
        <rect x="-14" y="-50" width="9" height="9" />
        <rect x="6" y="-50" width="9" height="9" />
        <circle cx="12" cy="-104" r="8" />
      </g>
      <path className="ship-hull" d="M-92-34H96L78 8H-70z" fill={hull} />
      <path className="ship-stripe" d="M-84-14H90l-5 10H-77z" fill="#ff6a4d" />
    </g>
  );
}
