"use client";
/* The 48 hours when friends count double: a strip at the top of the page, and the state the friends quest reads.
   It starts with the tweet in config.ts and goes away by itself. */
import { useEffect, useState } from "react";
import { BONUS_END, BONUS_HOURS, BONUS_START, applyClosed } from "../_lib/config";
import { FRIEND_BONUS, FRIEND_SCORE } from "../_lib/quest";

export type Phase = "soon" | "live" | "off";
export const bonusPhase = (now: number): Phase => (applyClosed(now) ? "off" : !BONUS_START || now < BONUS_START ? "soon" : now < BONUS_END ? "live" : "off");
/** Null until the browser knows the time, so the saved page never shows an old state. */
export function useBonus() {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => { const tick = () => setNow(Date.now()), t = setInterval(tick, 1000); tick(); return () => clearInterval(t); }, []);
  return now == null ? null : { phase: bonusPhase(now), left: Math.max(0, BONUS_END - now) };
}
const two = (n: number) => String(n).padStart(2, "0");
const clock = (ms: number) => { const s = Math.floor(ms / 1000); return `${two(Math.floor(s / 3600))}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`; };
export const bonusEnds = () => `${new Date(BONUS_END).toLocaleString("en-US", { timeZone: "America/Los_Angeles", weekday: "long", hour: "numeric", minute: "2-digit" })} PST`;

export function BonusBar() {
  const b = useBonus();
  if (!b || b.phase === "off") return null;
  return (
    <a className={`bonus ${b.phase}`} href="#friends">
      <b className="bonus-x" aria-hidden>2x</b>
      <span className="bonus-say"><b>{b.phase === "live" ? "Double friend points are on" : "Double friend points are coming"}</b>
        <span>{b.phase === "live" ? `${FRIEND_BONUS} points for each friend who applies and scores ${FRIEND_SCORE} or more. Ends ${bonusEnds()}.` : `${BONUS_HOURS} hours, ${FRIEND_BONUS} points per friend. Starts soon.`}</span></span>
      {b.phase === "live" && <span className="bonus-t num" role="timer" aria-label={`Ends ${bonusEnds()}`}>{clock(b.left)}</span>}
    </a>
  );
}
