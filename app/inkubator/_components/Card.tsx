"use client";
/* The page's centrepiece: a black Crack Card that splits open in gold as the Ink Credit Score rises. Every handle has its
   own cracks, and the finish gets brighter with the score. The share image is drawn from the same rules. */
import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { COLORS, cracksFor, finish, opened, type Color } from "../_lib/cracks";
import { stage } from "../_lib/score";
import { Art } from "./Art";

/** Counts up to a new score, so the number and the cracks land together. */
function useCount(to: number | null) {
  const [n, setN] = useState(to), from = useRef(0);
  useEffect(() => {
    if (to == null || matchMedia("(prefers-reduced-motion: reduce)").matches) { setN(to); from.current = to ?? 0; return; }
    const start = Date.now(), a = from.current;
    const t = setInterval(() => { const p = Math.min(1, (Date.now() - start) / 1100), v = Math.round(a + (to - a) * (1 - (1 - p) ** 3)); setN(v); from.current = v; if (p === 1) clearInterval(t); }, 30);
    return () => clearInterval(t);
  }, [to]);
  return n;
}

export function Card({ score, busy, who, pic, title, color = "violet" }: { score: number | null; busy: boolean; who?: string; pic?: string; title?: string; color?: Color }) {
  const cracks = useMemo(() => cracksFor(who ?? "inkubator"), [who]);
  const shown = useCount(score), s = score ?? 48, f = finish(s, color); // before a scan, show a half-cracked sample
  const tilt = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse") return;
    const r = e.currentTarget.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
    e.currentTarget.style.setProperty("--ry", `${x * 14}deg`); e.currentTarget.style.setProperty("--rx", `${y * -12}deg`);
  };
  const flat = (e: PointerEvent<HTMLDivElement>) => { e.currentTarget.style.removeProperty("--ry"); e.currentTarget.style.removeProperty("--rx"); };
  return (
    <div className="cc-wrap" onPointerMove={tilt} onPointerLeave={flat}>
      {score == null && <div className="cc-back" aria-hidden><Art seed="back 1" color="pink" /><Art seed="back 4" color="teal" /></div>}
      <div className={`cc ${busy ? "busy" : ""}`} style={{ "--a": f.a, "--b": f.b, "--c": f.c, "--edge": f.edge, "--glow": f.glow } as CSSProperties} role="img" aria-label={score == null ? "A sample Crack Card" : `${who ? `@${who}'s` : "Your"} Crack Card. Ink Credit Score ${score}, ${stage(score).name}`}>
        <svg viewBox="0 0 640 404" aria-hidden>
          {cracks.map(({ at, d }, i) => {
            const open = opened(s, at), line = { strokeDasharray: "1 2", strokeDashoffset: 1 - open, opacity: open ? 1 : 0, transitionDelay: `${i * 80}ms` };
            return <g key={`${who}${at}`} fill="none" strokeLinejoin="round" strokeLinecap="round" className="crack">
              <path d={d} pathLength={1} stroke="#f6b026" strokeWidth={18} strokeOpacity=".2" style={line} />
              <path d={d} pathLength={1} stroke="#ffd98a" strokeWidth={2 + open * 3.5} style={line} />
            </g>;
          })}
        </svg>
        <i className="cc-shine" key={`${who}${score}${color}`} aria-hidden />
        <span className="cc-brand">Crack Card</span>
        <span className="cc-chip" />
        <span className="cc-pic">{pic ? <img src={pic} alt="" referrerPolicy="no-referrer" onError={(e) => { e.currentTarget.style.visibility = "hidden"; }} /> : <b>{who ? who[0].toUpperCase() : "?"}</b>}</span>
        <span className="cc-score"><b className="num">{score == null ? "?" : shown ?? score}</b><span>Ink Credit Score</span></span>
        <span className="cc-foot"><span>{who ? `@${who}` : "@you"}</span><span>{score == null ? "Not scanned yet" : `${stage(score).name}${title ? `, ${title.toLowerCase()}` : ""}`}</span></span>
      </div>
    </div>
  );
}

/** Pick a colour for the card you share. */
export function Colors({ score, value, onPick }: { score: number; value: Color; onPick: (c: Color) => void }) {
  return (
    <fieldset className="hues">
      <legend>Pick your card color</legend>
      <div>{COLORS.map((c) => { const f = finish(Math.max(score, 45), c.key); return <label key={c.key} title={c.name}>
        <input type="radio" name="card-color" checked={value === c.key} onChange={() => onPick(c.key)} aria-label={c.name} />
        <i style={{ background: c.key === "black" ? "#19171f" : `linear-gradient(135deg, ${f.glow}, ${f.a})` }} aria-hidden />
      </label>; })}</div>
    </fieldset>
  );
}
