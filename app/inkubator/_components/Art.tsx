/* Crack Cards as decoration: the real art in different colours, without anyone's details. Hidden from screen readers. */
import type { CSSProperties } from "react";
import { cracksFor, finish, opened, type Color } from "../_lib/cracks";

export function Art({ seed, color, score = 72 }: { seed: string; color: Color; score?: number }) {
  const f = finish(score, color);
  return (
    <div className="art" style={{ "--a": f.a, "--b": f.b, "--c": f.c, "--edge": f.edge } as CSSProperties} aria-hidden>
      <svg viewBox="0 0 640 404">
        {cracksFor(seed).filter((c) => opened(score, c.at) > 0.3).map((c) => <path key={c.at} d={c.d} fill="none" stroke="#ffd98a" strokeWidth={6} strokeLinejoin="round" strokeLinecap="round" />)}
        <rect x="44" y="96" width="70" height="52" rx="11" fill="#f6b026" /><path d="M44 122H114M79 96V148" stroke="#0c0320" strokeOpacity=".6" strokeWidth="4" />
        <rect x="424" y="48" width="168" height="168" rx="26" fill="#0c0320" fillOpacity=".55" stroke="#ffd98a" strokeWidth="4" />
        <path d="M508 78C538 78 556 116 556 144C556 172 535 188 508 188C481 188 460 172 460 144C460 116 478 78 508 78Z" fill={f.edge} /><path d="M462 138L480 126L494 146L510 126L526 146L540 128L554 138" fill="none" stroke="#0c0320" strokeWidth="7" strokeLinejoin="round" />
      </svg>
      <span>Crack Card</span>
    </div>
  );
}
const HAND: Color[] = ["teal", "pink", "violet", "orange", "blue"];
/** Five cards held like a hand. */
export const Hand = () => <div className="hand" aria-hidden>{HAND.map((c, i) => <Art key={c} seed={`hand ${i + 2}`} color={c} score={62 + i * 6} />)}</div>;
