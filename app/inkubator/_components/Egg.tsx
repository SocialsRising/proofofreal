"use client";
/* The page's centrepiece: an ink-black egg that cracks open as an applicant's score rises. */
import { useState } from "react";
import { EGG } from "../_lib/client";
import { MAX_BASE, stage } from "../_lib/score";

// Each crack starts at a score and is fully open 22 points later.
const CRACKS: [number, string][] = [
  [8, "M160 120L146 150L170 172L150 204L166 226"],
  [24, "M166 226L196 238L206 268L236 276L246 304"],
  [38, "M150 204L118 214L108 244L78 250L64 282"],
  [54, "M170 172L204 160L218 130L248 142"],
  [66, "M146 150L112 142L98 112L76 118"],
  [80, "M108 244L124 276L112 306L132 340M206 268L190 300L204 336"],
];

export function Egg({ score, busy, who }: { score: number | null; busy: boolean; who?: string }) {
  const [tap, setTap] = useState(0);
  const s = Math.min(score ?? 0, MAX_BASE), st = stage(score ?? 0);
  return (
    <div className="egg-wrap">
      <button type="button" className={`egg ${busy ? "busy" : ""}`} onClick={() => setTap((t) => t + 1)} aria-label={score == null ? "An uncracked egg" : `${who ? `@${who}'s` : "Your"} egg. Score ${score}, ${st.name}`}>
        <svg key={tap} viewBox="0 0 320 400" aria-hidden className={tap ? "wobble" : "drop"}>
          <defs>
            <radialGradient id="eg-body" cx=".34" cy=".26" r=".9"><stop offset="0" stopColor="#5b2bc0" /><stop offset=".42" stopColor="#2b1064" /><stop offset="1" stopColor="#0c0320" /></radialGradient>
            <linearGradient id="eg-rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#b896ff" /><stop offset=".5" stopColor="#5a25c9" /><stop offset="1" stopColor="#9a6bff" /></linearGradient>
          </defs>
          <path d={EGG} fill="url(#eg-body)" stroke="url(#eg-rim)" strokeWidth="3" />
          <ellipse cx="100" cy="112" rx="17" ry="40" transform="rotate(26 100 112)" fill="#d9c6ff" opacity=".26" />
          {CRACKS.map(([at, d], i) => {
            const open = score == null ? 0 : Math.max(0, Math.min(1, (s - at) / 22));
            const line = { strokeDasharray: 1, strokeDashoffset: 1 - open, opacity: open ? 1 : 0, transitionDelay: `${i * 90}ms` };
            return <g key={at} fill="none" strokeLinejoin="round" strokeLinecap="round" className="crack">
              <path d={d} pathLength={1} stroke="#f6b026" strokeWidth={14} strokeOpacity=".22" style={line} />
              <path d={d} pathLength={1} stroke="#ffd98a" strokeWidth={2 + open * 3} style={line} />
            </g>;
          })}
        </svg>
        {score != null && <span className="egg-score"><b>{score}</b><span>{st.name}</span></span>}
      </button>
    </div>
  );
}
