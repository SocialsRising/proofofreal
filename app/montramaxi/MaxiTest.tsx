"use client";
/* Montra Maxi Test: "How loud do you MOAN for MONTRA?" Enter an X handle (and a wallet for bag boosts), get a moan level
   in dB, a title and a card to post. The link in the post shows the person's own card on X. */
import { useEffect, useMemo, useRef, useState } from "react";
import { BAGS_CAP, BASE_DB, DB, EARLY, FOLLOWER_RANGES, MONTRA, TIERS, VIBE_MAX, cleanHandle, montraLink, nextTier, shareText, tierByKey, tierFor, type Part, type Result, type TierKey } from "./_lib/maxi";

type Score = {
  result: Result; r: string | null; parts: Part[]; wallet: boolean; followers: number | null; xFound: boolean; shareUrl: string;
  holdings: { montra: number; early: number; bags: { symbol: string; address: string; amount: number; db: number }[] } | null;
};
const LOADING = ["Calibrating the moan-o-meter…", "Counting your followers…", "Sniffing your bags…", "Measuring decibels…", "Asking Elysium to listen closely…"];
const isWallet = (s: string) => /^0x[0-9a-fA-F]{40}$/.test(s.trim());

function Eq({ n = 28 }: { n?: number }) {
  return <div className="mx-eq" aria-hidden>{Array.from({ length: n }, (_, i) => <i key={i} style={{ animationDelay: `${(i * 137) % 900}ms`, animationDuration: `${700 + ((i * 53) % 500)}ms` }} />)}</div>;
}

export function MaxiTest({ shared }: { shared: { h: string; s: number; t: TierKey; n: string } | null }) {
  const [handle, setHandle] = useState("");
  const [wallet, setWallet] = useState("");
  const [phase, setPhase] = useState<"form" | "loading" | "followers" | "result">("form");
  const [err, setErr] = useState("");
  const [res, setRes] = useState<Score | null>(null);
  const [line, setLine] = useState(0);
  const [shown, setShown] = useState(0);
  const [cardOk, setCardOk] = useState(false);
  const [copied, setCopied] = useState(false);
  const top = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (phase !== "loading") return;
    const id = setInterval(() => setLine((l) => (l + 1) % LOADING.length), 900);
    return () => clearInterval(id);
  }, [phase]);

  // Count the score up for the reveal.
  useEffect(() => {
    if (phase !== "result" || !res) return;
    const end = res.result.s, t0 = performance.now();
    let raf = 0;
    const tick = (t: number) => { const k = Math.min(1, (t - t0) / 1100); setShown(Math.round(end * (1 - Math.pow(1 - k, 3)))); if (k < 1) raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [phase, res]);

  async function run(fr?: number) {
    setErr("");
    const h = cleanHandle(handle);
    if (!h) return setErr("Enter your X handle, like @mememaxxers.");
    if (wallet.trim() && !isWallet(wallet)) return setErr("That wallet address doesn't look right (0x… 40 characters).");
    setPhase("loading"); setLine(0); setCardOk(false); setCopied(false);
    try {
      const r = await fetch("/api/montramaxi/score", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ x: h, w: wallet.trim() || undefined, fr }) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error ?? "Something went wrong. Try again.");
      if (d.needFollowers) { setPhase("followers"); return; }
      setRes(d); setPhase("result");
      setTimeout(() => top.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
    } catch (e) { setErr((e as Error).message); setPhase("form"); }
  }

  const tier = res ? tierByKey(res.result.t) ?? tierFor(res.result.s) : null;
  const next = res ? nextTier(res.result.s) : null;
  const text = res ? shareText(res.result, res.shareUrl) : "";
  const card = res?.r ? `/api/montramaxi/card?r=${encodeURIComponent(res.r)}` : null;

  // Cheapest ways to get louder, from what the wallet holds now.
  const louder = useMemo(() => {
    if (!res) return [];
    const out: { text: string; db: number; href?: string }[] = [];
    const h = res.holdings;
    if (!res.wallet) out.push({ text: "Add your wallet: your $MONTRA, $EARLY and top Montra bags count", db: DB.large * 2 + BAGS_CAP });
    else {
      if ((h?.montra ?? 0) < 1_000) out.push({ text: "Hold 1K $MONTRA", db: DB.medium, href: montraLink(MONTRA) });
      else if ((h?.montra ?? 0) < 10_000) out.push({ text: "Hold 10K $MONTRA", db: DB.large - DB.medium, href: montraLink(MONTRA) });
      if ((h?.early ?? 0) < 1_000_000) out.push({ text: "Hold 1M $EARLY", db: DB.medium, href: montraLink(EARLY) });
      else if ((h?.early ?? 0) < 10_000_000) out.push({ text: "Hold 10M $EARLY", db: DB.large - DB.medium, href: montraLink(EARLY) });
      const bagsDb = res.parts.find((p) => p.key === "bags")?.db ?? 0;
      if (bagsDb < BAGS_CAP) out.push({ text: "Hold 10K+ of any top-15 Montra token (100K+ for more)", db: Math.min(DB.small, BAGS_CAP - bagsDb), href: "https://montramarkets.xyz/" });
    }
    const xdb = res.parts.find((p) => p.key === "x")?.db ?? 0;
    if (xdb < DB.large) out.push({ text: xdb === 0 ? "Grow your X to 1K followers" : xdb === DB.small ? "Grow your X to 10K followers" : "Grow your X to 20K followers", db: xdb === 0 ? DB.small : xdb === DB.small ? DB.medium - DB.small : DB.large - DB.medium });
    return out.slice(0, 4);
  }, [res]);

  async function download() {
    if (!card) return;
    const blob = await fetch(card).then((r) => r.blob());
    const file = new File([blob], `montra-maxi-${res!.result.h}.png`, { type: "image/png" });
    // Phones: the share sheet (post with the image attached). Desktop: save the file.
    const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
    if (nav.canShare?.({ files: [file] }) && /Mobi|Android/i.test(navigator.userAgent)) {
      try { await nav.share({ files: [file], text }); return; } catch { /* fall through to download */ }
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = file.name; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const copy = () => navigator.clipboard?.writeText(text).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1800); });
  const reset = () => { setPhase("form"); setRes(null); setHandle(""); setWallet(""); window.scrollTo({ top: 0, behavior: "smooth" }); };

  return (
    <main className="mx-main">
      <div className="mx-glow" aria-hidden />
      <header className="mx-top">
        <span className="mx-pill">🔊 Montra Maxi Test</span>
        <a href="https://x.com/mememaxxers" target="_blank" rel="noopener noreferrer">@mememaxxers ↗</a>
      </header>

      {shared && phase === "form" && (
        <div className="mx-shared">
          <b>@{shared.h}</b> moans at <b>{shared.s} dB</b> for MONTRA: {tierByKey(shared.t)?.name} {tierByKey(shared.t)?.emoji}. Think you&apos;re louder?
        </div>
      )}

      {phase !== "result" && (
        <section className="mx-hero">
          <Eq />
          <h1>How loud do you <span className="pink">MOAN</span> for <span className="gold">MONTRA</span>?</h1>
          <p className="mx-lead">Your X + your bags → your moan level in decibels. From ASMR Moaner to Moaner Addict. 10 seconds, free, read-only.</p>

          {phase === "loading" ? (
            <div className="mx-loading" role="status"><Eq n={14} /><span>{LOADING[line]}</span></div>
          ) : phase === "followers" ? (
            <div className="mx-card mx-form">
              <p className="mx-q">X is being shy right now 🙈 How many followers does <b>@{cleanHandle(handle)}</b> have?</p>
              <div className="mx-chips">{FOLLOWER_RANGES.map((r, i) => <button key={r} type="button" className="mx-chip" onClick={() => run(i)}>{r}</button>)}</div>
              <button type="button" className="mx-linkbtn" onClick={() => setPhase("form")}>← Back</button>
            </div>
          ) : (
            <form className="mx-card mx-form" onSubmit={(e) => { e.preventDefault(); run(); }}>
              <label>
                <span>Your X</span>
                <input value={handle} onChange={(e) => setHandle(e.target.value)} placeholder="@yourhandle" autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={60} />
              </label>
              <label>
                <span>Your Elysium wallet <em>optional · up to +80 dB</em></span>
                <input className="mono" value={wallet} onChange={(e) => setWallet(e.target.value)} placeholder="0x…" autoComplete="off" spellCheck={false} maxLength={42} />
              </label>
              <button className="mx-go" type="submit">Measure my moan 🔊</button>
              {err && <p className="mx-err">{err}</p>}
              <p className="mx-fine">Read-only: we never ask you to sign or connect. Your wallet stays out of your share link.</p>
            </form>
          )}
        </section>
      )}

      {phase === "result" && res && tier && (
        <section className="mx-result" ref={top}>
          <div className="mx-score" style={{ ["--tc" as string]: tier.color }}>
            <div className="mx-score-num"><b>{shown}</b><span>dB</span></div>
            <div className="mx-score-title">{tier.name} {tier.emoji}</div>
            <p>{tier.line} <span className="mx-like">About as loud as {tier.like}.</span></p>
            <div className="mx-meter">{[...TIERS].reverse().map((t) => <i key={t.key} className={res.result.s >= t.min ? "on" : ""} style={{ ["--c" as string]: t.color }} title={t.name} />)}</div>
            {next && <p className="mx-next">+{next.min - res.result.s} dB to <b>{next.name} {next.emoji}</b></p>}
          </div>

          <div className="mx-cardimg">
            {card ? <img src={card} alt={`${tier.name}: ${res.result.s} dB`} width={1200} height={630} onLoad={() => setCardOk(true)} className={cardOk ? "ok" : ""} /> : null}
            {!cardOk && <div className="mx-cardph"><Eq n={18} /><span>Printing your card…</span></div>}
          </div>

          <div className="mx-share">
            <a className="mx-go" href={`https://x.com/intent/post?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer">Post my moan on X 🔊</a>
            <button type="button" className="mx-btn" onClick={download} disabled={!cardOk}>Download card</button>
            <button type="button" className="mx-btn" onClick={copy}>{copied ? "Copied ✓" : "Copy post"}</button>
          </div>
          <pre className="mx-post">{text}</pre>

          <div className="mx-tease">
            <b>👀 Psst, $MOAN airdrop?</b>
            <span>Word is the loudest moaners who post their result could catch a $MOAN airdrop. Post it, tag your friends, keep your wallet loaded.</span>
          </div>

          <div className="mx-grid">
            <div className="mx-card">
              <h3>Your moan, measured</h3>
              <ul className="mx-parts">
                {res.parts.map((p) => (
                  <li key={p.key} className={p.db ? "" : "zero"}>
                    <span>{p.label}</span>
                    <b>+{p.db} dB</b>
                  </li>
                ))}
                <li className="total"><span>Total</span><b>{res.result.s} dB</b></li>
              </ul>
              {!res.xFound && <p className="mx-fine">Followers self-reported (X didn&apos;t answer).</p>}
            </div>
            <div className="mx-card">
              <h3>Get louder</h3>
              <ul className="mx-louder">
                {louder.map((l) => <li key={l.text}><span>{l.href ? <a href={l.href} target="_blank" rel="noopener noreferrer">{l.text} ↗</a> : l.text}</span><b>+{l.db} dB</b></li>)}
              </ul>
              <button type="button" className="mx-btn" onClick={reset}>Test a friend</button>
            </div>
          </div>
        </section>
      )}

      <section className="mx-ladder">
        <h2>The moan ladder</h2>
        <ol>
          {[...TIERS].reverse().map((t, i, arr) => {
            const hi = i < arr.length - 1 ? arr[i + 1].min - 1 : null;
            const me = res && res.result.t === t.key;
            return (
              <li key={t.key} className={me ? "me" : ""} style={{ ["--c" as string]: t.color }}>
                <span className="mx-l-emoji">{t.emoji}</span>
                <div><b>{t.name}</b><small>{hi != null ? `${t.min}–${hi} dB` : `${t.min}+ dB`} · {t.like}</small></div>
              </li>
            );
          })}
        </ol>
        <details className="mx-how">
          <summary>How it&apos;s scored</summary>
          <ul>
            <li>Everyone starts at {BASE_DB} dB, plus a 0–{VIBE_MAX} dB vibe check.</li>
            <li>X followers: 1K+ <b>+{DB.small}</b>, 10K+ <b>+{DB.medium}</b>, 20K+ <b>+{DB.large}</b>.</li>
            <li>$MONTRA: 1K+ <b>+{DB.medium}</b>, 10K+ <b>+{DB.large}</b>. $EARLY: 1M+ <b>+{DB.medium}</b>, 10M+ <b>+{DB.large}</b>.</li>
            <li>Each other top-15 Montra token (by market cap): 10K+ <b>+{DB.small}</b>, 100K+ <b>+{DB.medium}</b>, up to <b>+{BAGS_CAP}</b>.</li>
          </ul>
        </details>
      </section>

      <footer className="mx-foot">
        <span>Fan-made for fun by <a href="https://x.com/mememaxxers" target="_blank" rel="noopener noreferrer">@mememaxxers</a> · <a href="/incubator/montra">Free Montra airdrop Copilot</a></span>
        <span>Not affiliated with Montra. Not financial advice. Any airdrop is at the team&apos;s discretion and not promised.</span>
      </footer>
    </main>
  );
}
