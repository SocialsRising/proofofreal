"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Bonus } from "../_components/Bits";
import { EarlyCta } from "../_components/EarlyCta";
import { LAUNCHPADS, PARENT, RESULTS, type Result } from "../_lib/config";
import { montra, pct, safeUrl, usd, type DirToken, type TokenCard } from "../_lib/montra";

const Check = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden><path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
);

function ResultCard({ r, live }: { r: Result; live?: TokenCard }) {
  return (
    <article className="result">
      <header>
        {safeUrl(live?.imageUrl) ? <img src={safeUrl(live?.imageUrl)!} alt="" /> : <span className="ph" />}
        <div><b>{r.name}</b>{r.ticker && <small>${r.ticker}</small>}</div>
        <span className="date">{r.date}</span>
      </header>
      <h3>{r.headline}</h3>
      {r.points && <ul>{r.points.map((p) => <li key={p}>{p}</li>)}</ul>}
      {r.quote && <blockquote>“{r.quote.text}”<cite>— {r.quote.href ? <a href={r.quote.href} target="_blank" rel="noopener noreferrer">{r.quote.by}</a> : r.quote.by}</cite></blockquote>}
      {live && (
        <dl className="live">
          <div><dt>Market cap</dt><dd>{usd(live.marketCapUsd)}</dd></div>
          <div><dt>24h</dt><dd className={(live.change24hPct ?? 0) >= 0 ? "up" : "down"}>{pct(live.change24hPct)}</dd></div>
          <div><dt>Holders</dt><dd>{live.holders > 0 ? live.holders.toLocaleString() : "—"}</dd></div>
        </dl>
      )}
      {r.links && <div className="rlinks">{r.links.map((l) => l.href.startsWith("/") ? <Link key={l.href} href={l.href}>{l.label} →</Link> : <a key={l.href} href={l.href} target="_blank" rel="noopener noreferrer">{l.label} ↗</a>)}</div>}
    </article>
  );
}

export default function IncubatorHome() {
  const [mine, setMine] = useState<DirToken[] | null>(null);
  const [live, setLive] = useState<Record<string, TokenCard>>({});

  useEffect(() => {
    montra.incubated().then(setMine).catch(() => setMine([]));
    Promise.all(RESULTS.filter((r) => r.token).map((r) => montra.token(r.token!).then((d) => [r.token!, d] as const).catch(() => null)))
      .then((xs) => setLive(Object.fromEntries(xs.filter(Boolean) as [string, TokenCard][])));
  }, []);

  const totals = useMemo(() => {
    const l = mine ?? [];
    return { n: l.length, mcap: l.reduce((s, t) => s + (t.marketCapUsd ?? 0), 0), holders: l.reduce((s, t) => s + (t.holders ?? 0), 0) };
  }, [mine]);

  return (
    <>
      <section className="hero">
        <div className="hero-copy">
          <div className="eyebrow live"><i />Live on {LAUNCHPADS.map((l) => l.name).join(" and ")} · Elysium</div>
          <h1>Launch with a team<br /><span className="dim">behind you.</span></h1>
          <p className="lead">Pair your token with $MONTRA, Elysium&apos;s #1 runner, keep most of the fees, and get the {PARENT} team and creators behind it from day one.</p>
          <ul className="checks">
            <li><Check />Paired with $MONTRA</li>
            <li><Check />Keep up to 3.6% of every trade</li>
            <li><Check />{PARENT} team + creator marketing</li>
            <li><Check />Airdrops for $EARLY holders</li>
          </ul>
          <div className="ctas">
            <Link className="btn primary lg gold" href="/incubator/elysium/launch">Launch MONTRA Paired AI</Link>
            <Link className="btn lg" href="/incubator/elysium/launch?template=stock">Launch a stock meme</Link>
          </div>
          <div className="hero-bonus">
            <Link className="bonus" href="/incubator/anvil"><span className="bonus-dot" aria-hidden /><span><b>New: JPEG Anvil</b> Swap between your token and your NFT collection at one fixed rate.</span><span className="bonus-go" aria-hidden>→</span></Link>
            <Link className="bonus" href="/incubator/genesis"><span className="bonus-dot" aria-hidden /><span><b>New: Genesis NFT Incubator</b> Mint your genesis collection with a community on day one, then launch your token.</span><span className="bonus-go" aria-hidden>→</span></Link>
            {LAUNCHPADS.map((l) => <Bonus key={l.key} lp={l} />)}
          </div>
        </div>
        <div className="hero-art" aria-hidden><img src="/incubator/early-bird.webp" alt="" width={720} height={720} /></div>
      </section>

      <section className="statline" aria-label="Incubator numbers">
        <div><b>{mine == null ? "…" : totals.n}</b><span>Projects incubated</span></div>
        <div><b>{mine == null ? "…" : usd(totals.mcap)}</b><span>Combined market cap</span></div>
        <div><b>{mine == null ? "…" : totals.holders.toLocaleString()}</b><span>Combined holders</span></div>
      </section>

      <section className="blk" id="how">
        <div className="sh"><div className="eyebrow">How it works</div><h2>Three steps</h2></div>
        <ol className="steps">
          <li><span className="n">01</span><h3>Launch</h3><p>Pick MONTRA Paired AI, stock meme or utility, then a name, image and fee, and confirm on Montra. The whole supply goes straight into the pool.</p></li>
          <li><span className="n">02</span><h3>Send EARLY 1–5%</h3><p>The more you send, the bigger the push from the team and {PARENT} creators, and $EARLY holders get a stake in your launch.</p></li>
          <li><span className="n">03</span><h3>Grow together</h3><p>Fees keep working for you, your holders or buybacks, depending on the template, and every launch earns Montra Season 2 airdrop points.</p></li>
        </ol>
      </section>

      <section className="blk" id="results">
        <div className="sh"><div className="eyebrow">Incubator results</div><h2>Projects growing with EARLY</h2></div>
        <div className="results">
          {RESULTS.map((r) => <ResultCard key={r.name} r={r} live={r.token ? live[r.token] : undefined} />)}
          <Link className="result next" href="/incubator/elysium/launch"><span className="eyebrow">Your project here</span><h3>Your launch could be next week&apos;s story.</h3><span className="go">Launch through EARLY →</span></Link>
        </div>
      </section>

      <EarlyCta />

      <section className="blk">
        <div className="cta">
          <img src="/incubator/early-bird.webp" alt="" aria-hidden />
          <div><h2>Ready when you are.</h2><p>One transaction. The team is ready the moment it confirms.</p></div>
          <Link className="btn primary lg gold" href="/incubator/elysium/launch">Launch a token</Link>
        </div>
      </section>
    </>
  );
}
