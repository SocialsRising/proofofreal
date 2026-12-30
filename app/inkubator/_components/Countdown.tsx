"use client";
/* Time left to apply. Starts empty, so the saved page never shows an old number. */
import { useEffect, useState } from "react";
import { APPLY_CLOSES, CLOSES_TEXT } from "../_lib/config";

const two = (n: number) => String(n).padStart(2, "0");
export function Countdown({ onEnd }: { onEnd?: () => void }) {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => { const l = Math.max(0, APPLY_CLOSES - Date.now()); setLeft(l); if (!l) { clearInterval(t); onEnd?.(); } };
    const t = setInterval(tick, 1000); tick();
    return () => clearInterval(t);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (left === 0) return null;
  const s = Math.floor((left ?? 0) / 1000), parts = [[Math.floor(s / 86_400), "days"], [Math.floor(s / 3600) % 24, "hours"], [Math.floor(s / 60) % 60, "min"], [s % 60, "sec"]] as const;
  return (
    <div className="count" role="timer" aria-label={`Applications close ${CLOSES_TEXT}`}>
      <div className="count-n" aria-hidden>{parts.map(([n, w], i) => <span key={w}><b className="num">{left == null ? "--" : i ? two(n) : n}</b><small>{w}</small></span>)}</div>
      <p>left to apply. Closes {CLOSES_TEXT}.</p>
    </div>
  );
}
