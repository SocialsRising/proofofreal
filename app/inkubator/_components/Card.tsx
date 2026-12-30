"use client";
/* The page's centrepiece: a black Inkubator Card that splits open in gold as the Ink Credit Score rises. Every handle has its
   own cracks, and the finish gets brighter with the score. The share image is drawn from the same rules. */
import { useMemo, type CSSProperties, type PointerEvent } from "react";
import { cracksFor, finish, opened } from "../_lib/cracks";
import { stage } from "../_lib/score";

export function Card({ score, busy, who, pic, title }: { score: number | null; busy: boolean; who?: string; pic?: string; title?: string }) {
  const cracks = useMemo(() => cracksFor(who ?? "inkubator"), [who]);
  const s = score ?? 48, f = finish(s); // before a scan, show a half-cracked sample
  const tilt = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse") return;
    const r = e.currentTarget.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
    e.currentTarget.style.setProperty("--ry", `${x * 14}deg`); e.currentTarget.style.setProperty("--rx", `${y * -12}deg`);
  };
  const flat = (e: PointerEvent<HTMLDivElement>) => { e.currentTarget.style.removeProperty("--ry"); e.currentTarget.style.removeProperty("--rx"); };
  return (
    <div className="cc-wrap" onPointerMove={tilt} onPointerLeave={flat}>
      <div className={`cc ${busy ? "busy" : ""}`} style={{ "--a": f.a, "--b": f.b, "--c": f.c, "--edge": f.edge } as CSSProperties} role="img" aria-label={score == null ? "A sample Inkubator Card" : `${who ? `@${who}'s` : "Your"} Inkubator Card. Ink Credit Score ${score}, ${stage(score).name}`}>
        <svg viewBox="0 0 640 404" aria-hidden>
          {cracks.map(({ at, d }, i) => {
            const open = opened(s, at), line = { strokeDasharray: "1 2", strokeDashoffset: 1 - open, opacity: open ? 1 : 0, transitionDelay: `${i * 80}ms` };
            return <g key={`${who}${at}`} fill="none" strokeLinejoin="round" strokeLinecap="round" className="crack">
              <path d={d} pathLength={1} stroke="#f6b026" strokeWidth={18} strokeOpacity=".2" style={line} />
              <path d={d} pathLength={1} stroke="#ffd98a" strokeWidth={2 + open * 3.5} style={line} />
            </g>;
          })}
        </svg>
        <span className="cc-brand">Inkubator Card</span>
        <span className="cc-chip" />
        <span className="cc-pic">{pic ? <img src={pic} alt="" referrerPolicy="no-referrer" onError={(e) => { e.currentTarget.style.visibility = "hidden"; }} /> : <b>{who ? who[0].toUpperCase() : "?"}</b>}</span>
        <span className="cc-score"><b>{score ?? "?"}</b><span>Ink Credit Score</span></span>
        <span className="cc-foot"><span>{who ? `@${who}` : "@you"}</span><span>{score == null ? "Not scanned yet" : `${stage(score).name}${title ? `, ${title.toLowerCase()}` : ""}`}</span></span>
      </div>
    </div>
  );
}
