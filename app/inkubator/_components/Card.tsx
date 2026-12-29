"use client";
/* The page's centrepiece: a black Crack Card that splits open in gold as the Ink Credit Score rises. */
import type { PointerEvent } from "react";
import { CRACKS } from "../_lib/cracks";
import { MAX_BASE, stage } from "../_lib/score";

export function Card({ score, busy, who }: { score: number | null; busy: boolean; who?: string }) {
  const s = Math.min(score ?? 0, MAX_BASE);
  const tilt = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse") return;
    const r = e.currentTarget.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
    e.currentTarget.style.setProperty("--ry", `${x * 14}deg`); e.currentTarget.style.setProperty("--rx", `${y * -12}deg`);
  };
  const flat = (e: PointerEvent<HTMLDivElement>) => { e.currentTarget.style.removeProperty("--ry"); e.currentTarget.style.removeProperty("--rx"); };
  return (
    <div className="cc-wrap" onPointerMove={tilt} onPointerLeave={flat}>
      <div className={`cc ${busy ? "busy" : ""}`} role="img" aria-label={score == null ? "A blank Crack Card" : `${who ? `@${who}'s` : "Your"} Crack Card. Ink Credit Score ${score}, ${stage(score).name}`}>
        <svg viewBox="0 0 640 404" aria-hidden preserveAspectRatio="none">
          {CRACKS.map(([at, d], i) => {
            // A blank card shows its first crack, so it reads as a Crack Card before anyone scans.
            const open = score == null ? (i === 0 ? 0.6 : 0) : Math.max(0, Math.min(1, (s - at) / 22));
            const line = { strokeDasharray: 1, strokeDashoffset: 1 - open, opacity: open ? 1 : 0, transitionDelay: `${i * 90}ms` };
            return <g key={at} fill="none" strokeLinejoin="round" strokeLinecap="round" className="crack">
              <path d={d} pathLength={1} stroke="#f6b026" strokeWidth={16} strokeOpacity=".2" style={line} />
              <path d={d} pathLength={1} stroke="#ffd98a" strokeWidth={2 + open * 3.5} style={line} />
            </g>;
          })}
        </svg>
        <span className="cc-brand">Crack Card</span>
        <span className="cc-chip" />
        <span className="cc-score"><b>{score ?? "?"}</b><span>Ink Credit Score</span></span>
        <span className="cc-foot"><span>{who ? `@${who}` : "Your name here"}</span><span>{score == null ? "Not scanned yet" : stage(score).name}</span></span>
      </div>
    </div>
  );
}
