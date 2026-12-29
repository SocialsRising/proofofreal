"use client";
/* The fee split: one bar, one row per receiver, sliders for the parts a creator can change. */
import { CRACK_TOKEN, EXPLORER, FUNDS, short } from "../_lib/config";
import { MAX_EXTRA, MAX_TOTAL, PRESETS, STEP, extra, maxFor, pct, presetOpen, rows, setShare, total, type Dest, type Open, type Row, type Split as S } from "../_lib/fees";

export const OPEN: Open = { crack: !!FUNDS.crack, blue: !!FUNDS.blue };
export const NAMES: Record<Row["key"], string> = { you: "You, the creator", holders: "Your coin's holders", crack: "$CRACK", blue: "Ink blue chips", hkt: "HKT holders", hookit: "Hookit" };
const HINT: Record<Row["key"], string> = {
  you: "0.6% is the minimum",
  holders: "In ETH, up to hourly, claimed on Hookit",
  crack: OPEN.crack ? `ETH to the $CRACK fund, ${short(FUNDS.crack!)}` : "Coming. $CRACK isn't live yet",
  blue: OPEN.blue ? `ETH to the blue chip fund, ${short(FUNDS.blue!)}` : "Coming. HKT, SENTRY, QUOTRON, WIRED",
  hkt: "Set by Hookit", hookit: "Set by Hookit",
};
const isDest = (k: Row["key"]): k is Dest => k !== "hkt" && k !== "hookit";
const same = (a: S, b: S) => a.you === b.you && a.holders === b.holders && a.crack === b.crack && a.blue === b.blue;

export function Bar({ split, small }: { split: S; small?: boolean }) {
  const list = rows(split).filter((r) => r.bps > 0);
  return (
    <div className={`bar ${small ? "small" : ""}`} role="img" aria-label={list.map((r) => `${NAMES[r.key]} ${pct(r.bps)}`).join(", ")}>
      {list.map((r) => <span key={r.key} className={`seg s-${r.key}`} style={{ flexGrow: r.bps }} title={`${NAMES[r.key]}: ${pct(r.bps)}`} />)}
    </div>
  );
}
/** Plain list of who gets what, used in the review sheet. */
export function SplitList({ split }: { split: S }) {
  return (
    <ul className="split-list">
      {rows(split).filter((r) => r.bps > 0).map((r) => <li key={r.key}><span className={`sw s-${r.key}`} aria-hidden />{NAMES[r.key]}<b className="num">{pct(r.bps)}</b></li>)}
      <li className="sum">Total trading fee<b className="num">{pct(total(split))}</b></li>
    </ul>
  );
}

export function SplitPanel({ split, onChange }: { split: S; onChange: (s: S) => void }) {
  const full = extra(split) >= MAX_EXTRA;
  return (
    <div className="panel split">
      <h3>Every trade pays {pct(total(split))}, split like this</h3>
      <div className="presets" role="group" aria-label="Start from a split">
        {PRESETS.map((p) => { const ok = presetOpen(p.split, OPEN); return (
          <button key={p.key} type="button" disabled={!ok} aria-pressed={same(p.split, split)} onClick={() => onChange(p.split)}><b>{p.name}</b><span>{ok ? p.note : "Opens with $CRACK"}</span></button>); })}
      </div>
      <Bar split={split} />
      <ul className="rows">
        <li className="row head" aria-hidden><span /><span>Share</span><span>On $100</span></li>
        {rows(split).map((r) => {
          const d = isDest(r.key) ? r.key : null, locked = d ? (d === "crack" && !OPEN.crack) || (d === "blue" && !OPEN.blue) : true;
          return (
            <li key={r.key} className={`row ${d && locked ? "soon" : ""}`}>
              <span className="row-name"><span className={`sw s-${r.key}`} aria-hidden /><span><b>{NAMES[r.key]}</b><small>{HINT[r.key]}</small></span></span>
              <b className="num">{pct(r.bps)}</b>
              <span className="num money">${(r.bps / 100).toFixed(2)}</span>
              {d && !locked && (
                <input type="range" className={`slide s-${r.key}`} min={0} max={MAX_EXTRA} step={STEP} value={split[d]} style={{ "--fill": `${(split[d] / MAX_EXTRA) * 100}%` } as React.CSSProperties}
                  aria-label={`${NAMES[r.key]}: extra share`} aria-valuetext={`${pct(r.bps)}, up to ${pct(r.bps - split[d] + maxFor(split, d, OPEN))} right now`} onChange={(e) => onChange(setShare(split, d, Number(e.target.value), OPEN))} />
              )}
            </li>
          );
        })}
        <li className="row sum"><b>Total</b><b className="num">{pct(total(split))}</b><b className="num money">${(total(split) / 100).toFixed(2)}</b></li>
      </ul>
      <p className={`fine ${full ? "warn" : ""}`} aria-live="polite">{full ? `You're at the ${pct(MAX_TOTAL)} cap. Lower one share to raise another.` : `You can go up to ${pct(MAX_TOTAL)} in total. The split can't be changed after launch.`}</p>
      <details className="how">
        <summary>How each share gets paid</summary>
        <dl>
          <dt>You</dt><dd>In ETH. Claim it on Hookit any time with the wallet you launched from.</dd>
          <dt>Your coin&apos;s holders</dt><dd>In ETH, not in your coin. Hookit splits it by how much each wallet holds, up to once an hour while people trade, and holders claim it there.</dd>
          <dt>$CRACK</dt><dd>{OPEN.crack ? <>Sent in ETH to a wallet run by our team. {CRACK_TOKEN ? <a href={`${EXPLORER}/token/${CRACK_TOKEN}`} target="_blank" rel="noopener noreferrer">$CRACK is at {short(CRACK_TOKEN)}</a> : "$CRACK isn't live yet"}. Nothing buys it or pays its holders automatically yet.</> : <>Off for now. $CRACK has no contract yet, so no launch can send fees to it.</>}</dd>
          <dt>Ink blue chips</dt><dd>{OPEN.blue ? <>Sent in ETH to a second team wallet, set aside for HKT, SENTRY, QUOTRON and WIRED. Those projects don&apos;t run it.</> : <>Off for now. It&apos;s meant for HKT, SENTRY, QUOTRON and WIRED, and opens with $CRACK.</>}</dd>
          <dt>HKT holders and Hookit</dt><dd>Part of Hookit&apos;s fixed 1% on every coin, along with your first 0.6%.</dd>
          {(OPEN.crack || OPEN.blue) && <><dt>What we can change</dt><dd>Only where the $CRACK and blue chip shares go, for example to a contract that buys and shares them out. We can&apos;t change your fee, your share, your coin or its liquidity.</dd></>}
        </dl>
      </details>
    </div>
  );
}
