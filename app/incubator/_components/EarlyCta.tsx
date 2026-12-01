"use client";
/* The "hold $EARLY" banner: airdrops from partner launches, Discord tiers and a big buy button, with live $EARLY stats. */
import { useEffect, useState } from "react";
import { LINKS } from "../_lib/config";
import { montra, usd, type TokenDetail } from "../_lib/montra";

const EARLY = "0x2a67aee95a8e28307d720685cf3e8b0ab10284a5";
export const EARLY_TIERS = ["1M", "5M", "10M", "20M", "30M"];

export function EarlyCta() {
  const [t, setT] = useState<TokenDetail | null>(null);
  useEffect(() => { montra.token(EARLY).then(setT).catch(() => {}); }, []);
  return (
    <section className="blk">
      <div className="earlycta">
        <img src="/incubator/early-bird.webp" alt="" aria-hidden width={160} height={160} />
        <div className="earlycta-txt">
          <div className="eyebrow">For $EARLY holders</div>
          <h2>Hold $EARLY, get more airdrops from every partner launch</h2>
          <p>Tokens launched through the EARLY incubator reward $EARLY holders. Higher tiers unlock premium perks in our Discord, including direct access to our top whales.</p>
          <p className="earlycta-buyback">🔁 <b>100% of EARLY&apos;s fee splits from incubated launches go to buying back $EARLY.</b></p>
          <div className="earlycta-tiers" aria-label="$EARLY tiers">{EARLY_TIERS.map((x) => <span key={x}>{x}</span>)}</div>
          <div className="earlycta-btns">
            <a className="btn primary xl" href={LINKS.earlyToken} target="_blank" rel="noopener noreferrer">Buy $EARLY on Montra ↗</a>
            <a className="btn lg" href={LINKS.discord} target="_blank" rel="noopener noreferrer">Join the Discord ↗</a>
          </div>
          {t && <p className="earlycta-live">Live: <b>{usd(t.marketCapUsd)}</b> market cap{t.holders > 0 ? <> · <b>{t.holders.toLocaleString()}</b> holders</> : null}</p>}
        </div>
      </div>
    </section>
  );
}
