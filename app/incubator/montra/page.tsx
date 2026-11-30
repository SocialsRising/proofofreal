"use client";
/* EARLY Montra Copilot: a free check of where a wallet stands in each part of the 25% MONTRA airdrop, using Montra's own
   public airdrop API (CORS-open, read-only), plus missions built from Montra's published rules. No keys, no AI costs. */
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { isAddress } from "viem";
import { useAccount } from "wagmi";
import { LINKS } from "../_lib/config";

const API = "https://api.montramarkets.xyz/api/airdrop";
const AIRDROP = "https://montramarkets.xyz/airdrop";

type Season = { points: string; trading: string; launching: string; levels: string; rank: number | null; ranks: { traders: number | null; creators: number | null };
  tokens: { token: string; symbol: string; trading: string; levels: string }[]; next: { text: string } | null; top10?: { weeks: unknown[] } };
type Retro = { status: string; found: boolean; estimate: string; excluded: { title?: string } | null; pools: { key: string; tier?: string; estimate?: string }[] };
type Lps = { points: string; rank: number | null; inRangeUsd: string; positions: unknown[] };
type Contrib = { points: string; rank: number | null; approved: number };
type Top10 = { week: { week: number; of: number; status: string }; rows: { rank: number; token: string; symbol: string; image?: string; cap: string; wallets: number }[] };
type Data = { season?: Season | null; retro?: Retro | null; lps?: Lps | null; contrib?: Contrib | null; top10?: Top10 | null };

const n = (s: string | number | null | undefined) => Number(s ?? 0);
const fmt = (v: string | number | null | undefined) => n(v).toLocaleString(undefined, { maximumFractionDigits: 0 });
const usd = (v: string | number) => `$${n(v).toLocaleString(undefined, { maximumFractionDigits: n(v) < 1000 ? 2 : 0 })}`;

async function get<T>(path: string, tries = 2): Promise<T | null> {
  for (let i = 0; i <= tries; i++) {
    try {
      const r = await fetch(`${API}${path}`, { signal: AbortSignal.timeout(12000) });
      const d = await r.json();
      if (r.ok && !d?.error) return d as T;
    } catch { /* retry */ }
    await new Promise((res) => setTimeout(res, 1200 * (i + 1)));
  }
  return null;
}

type Part = { key: string; num: number; title: string; share: string; official: string; status: "earning" | "none" | "check"; stat: React.ReactNode; tips: React.ReactNode[] };

function parts(d: Data): Part[] {
  const s = d.season, r = d.retro, l = d.lps, c = d.contrib, t = d.top10;
  const top10Weeks = s?.top10?.weeks?.length ?? 0;
  return [
    {
      key: "retro", num: 1, title: "Retroactive", share: "5%", official: "Active $HYPE, $KNTQ and Elysium users.",
      status: r?.found ? "earning" : r ? "none" : "check",
      stat: r == null ? "Couldn't load" : r.excluded ? `Not eligible: ${r.excluded.title ?? "excluded address"}` : r.found ? <>~<b>{fmt(r.estimate)}</b> MONTRA <small>(preliminary)</small></> : "Not on the list so far",
      tips: ["Based on HYPE/KNTQ/kHYPE held or staked since 30 Sep and real activity on Elysium. New activity after the cutoff doesn't count here.", <a key="a" href={AIRDROP} target="_blank" rel="noopener noreferrer">See the full criteria on Montra ↗</a>],
    },
    {
      key: "early", num: 2, title: "Early adopters", share: "5%", official: "Active creators and traders on Montra (Season 2 points).",
      status: n(s?.points) > 0 ? "earning" : s ? "none" : "check",
      stat: s == null ? "Couldn't load" : <><b>{fmt(s.points)}</b> pts{s.rank ? <> · rank <b>#{fmt(s.rank)}</b></> : null}<small>Trading {fmt(s.trading)} · Launching {fmt(s.launching)} · Levels {fmt(s.levels)}</small></>,
      tips: [
        s?.next?.text ?? "Trade tokens you believe in: points follow the dollars your position moves each day (repeat round trips count a quarter).",
        <>Launch: 100 pts for your first launch of the day. <Link key="l" href="/incubator/elysium/launch">Launch with EARLY →</Link></>,
        "Levels: a token you created that holds $15K / $25K / $50K / $100K / $500K pays 3K–100K pts once a season.",
      ],
    },
    {
      key: "top10", num: 3, title: "Top 10 tokens", share: "5%", official: "Discovering, trading and holding the top 10 Montra tokens.",
      status: top10Weeks > 0 ? "earning" : s ? "none" : "check",
      stat: <>{top10Weeks > 0 ? <><b>{top10Weeks}</b> week{top10Weeks > 1 ? "s" : ""} counted</> : "Not in the ten yet"}{t ? <small>Week {t.week.week} of {t.week.of} · {t.week.status}</small> : null}</>,
      tips: [
        "Hold one of the ten: every hour counts (up to $1K a wallet per token, $3K across the ten).",
        "Trading in the ten counts up to $50K a week; finding one early (a third of its best day or less, held a day) counts extra.",
        t ? <span key="t" className="mc-ten">{t.rows.slice(0, 10).map((x) => <a key={x.token} href={`https://montramarkets.xyz/token/${x.token}`} target="_blank" rel="noopener noreferrer">{x.image ? <img src={x.image} alt="" /> : null}${x.symbol}</a>)}</span> : null,
      ],
    },
    {
      key: "lps", num: 4, title: "Liquidity providers", share: "5%", official: "LPs in MONTRA's pool and in launch pools past the LP line.",
      status: n(l?.points) > 0 || n(l?.inRangeUsd) > 0 ? "earning" : l ? "none" : "check",
      stat: l == null ? "Couldn't load (Montra busy), try again" : <><b>{fmt(l.points)}</b> pts · {usd(l.inRangeUsd)} in range</>,
      tips: ["Counts liquidity kept in range over time, in MONTRA's pool or in pools past the LP line (about $500K market cap and $1K traded daily for 7 days).", "LP carries real risk (price moves, impermanent loss). Only add what you'd hold anyway."],
    },
    {
      key: "content", num: 5, title: "Referrals & content", share: "5%", official: "Verified quality referrals and content: posts, threads, videos.",
      status: n(c?.points) > 0 ? "earning" : c ? "none" : "check",
      stat: c == null ? "Couldn't load (Montra busy), try again" : <><b>{fmt(c.points)}</b> pts · {c.approved} approved</>,
      tips: [<>Submit original posts, threads or videos on Montra&apos;s airdrop page. <a key="s" href={AIRDROP} target="_blank" rel="noopener noreferrer">Submit ↗</a></>, <>Want feedback or amplification from other creators? <a key="d" href={LINKS.discord} target="_blank" rel="noopener noreferrer">Join the EARLY Discord ↗</a></>],
    },
  ];
}

/** Missions built from where the wallet stands. Ticks are saved in this browser, per wallet and day. */
function missions(d: Data): { id: string; text: React.ReactNode }[] {
  const out: { id: string; text: React.ReactNode }[] = [];
  const s = d.season;
  if (s?.next?.text) out.push({ id: "next", text: `Next milestone: ${s.next.text}` });
  if (!n(s?.launching)) out.push({ id: "launch", text: <>Launch your first token this season (100 pts). <Link href="/incubator/elysium/launch">Stock meme, meme or utility →</Link></> });
  if (!(s?.top10?.weeks?.length)) out.push({ id: "top10", text: "Research the current top 10 and hold one you believe in for at least a day." });
  if (!n(s?.trading)) out.push({ id: "trade", text: "Make a real trade in a Montra token you've researched (no wash trading: Montra discounts it anyway)." });
  if (!n(d.contrib?.points)) out.push({ id: "post", text: "Write one original post or thread about a Montra project, then submit it on Montra's airdrop page." });
  out.push({ id: "discord", text: <>Check in on the EARLY Discord and share what you found. <a href={LINKS.discord} target="_blank" rel="noopener noreferrer">Open Discord ↗</a></> });
  return out.slice(0, 6);
}

function Copilot() {
  const router = useRouter();
  const params = useSearchParams();
  const { address } = useAccount();
  const [input, setInput] = useState(params.get("w") ?? "");
  const [wallet, setWallet] = useState<string | null>(isAddress(params.get("w") ?? "") ? (params.get("w") as string).toLowerCase() : null);
  const [data, setData] = useState<Data | null>(null);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState<Record<string, boolean>>({});
  const dayKey = wallet ? `early-montra:${wallet}:${new Date().toISOString().slice(0, 10)}` : "";

  const load = useCallback(async (w: string) => {
    setLoading(true); setData(null);
    const [season, retro, lps, contrib, top10] = await Promise.all([
      get<Season>(`/wallets/${w}`), get<Retro>(`/retro/wallets/${w}`), get<Lps>(`/lps/wallets/${w}`), get<Contrib>(`/contributions/wallets/${w}`), get<Top10>("/top10"),
    ]);
    setData({ season, retro, lps, contrib, top10 }); setLoading(false);
  }, []);
  useEffect(() => { if (wallet) load(wallet); }, [wallet, load]);
  useEffect(() => { try { setDone(dayKey ? JSON.parse(localStorage.getItem(dayKey) ?? "{}") : {}); } catch { setDone({}); } }, [dayKey]);

  function check(w: string) {
    const a = w.trim().toLowerCase();
    if (!isAddress(a)) return;
    setWallet(a); setInput(a);
    router.replace(`/incubator/montra?w=${a}`, { scroll: false });
  }
  function tick(id: string) {
    const next = { ...done, [id]: !done[id] };
    setDone(next);
    try { localStorage.setItem(dayKey, JSON.stringify(next)); } catch { /* private mode */ }
  }

  const list = data ? parts(data) : [];
  const todo = data ? missions(data) : [];
  const earning = list.filter((p) => p.status === "earning").length;
  return (
    <>
      <section className="mc-hero">
        <div className="eyebrow live"><i />Free · EARLY Montra Copilot</div>
        <h1>Make the most of the<br /><span className="dim">MONTRA airdrop.</span></h1>
        <p className="lead">See where any wallet stands in all five parts of the 25% MONTRA airdrop, straight from Montra&apos;s own data, and get missions for what to do next.</p>
        <form className="mc-check" onSubmit={(e) => { e.preventDefault(); check(input); }}>
          <input className="inp mono" value={input} onChange={(e) => setInput(e.target.value)} placeholder="Paste a wallet address (0x…)" aria-label="Wallet address" />
          <button className="btn primary" type="submit" disabled={!isAddress(input.trim())}>Check</button>
          {address && <button className="btn" type="button" onClick={() => check(address)}>Use my wallet</button>}
        </form>
      </section>

      {wallet && (
        <section className="blk" style={{ paddingTop: 10 }}>
          {loading || !data ? <div className="empty">Reading Montra&apos;s airdrop data…</div> : (
            <>
              <div className="mc-sum">
                <div><b>{earning}/5</b><span>parts you&apos;re in</span></div>
                <div><b>{fmt(data.season?.points)}</b><span>Season 2 points</span></div>
                <div><b>{data.season?.rank ? `#${fmt(data.season.rank)}` : "—"}</b><span>rank</span></div>
                <div><b>{data.retro?.found ? `~${fmt(data.retro.estimate)}` : "—"}</b><span>retro MONTRA (prelim.)</span></div>
              </div>

              <div className="mc-parts">
                {list.map((p) => (
                  <article key={p.key} className={`mc-part ${p.status}`}>
                    <div className="mc-part-head"><span className="mc-num">{p.num}</span><div><b>{p.title}</b><small>{p.share} · {p.official}</small></div><span className={`mc-chip ${p.status}`}>{p.status === "earning" ? "Earning" : p.status === "none" ? "Not yet" : "Check"}</span></div>
                    <div className="mc-stat">{p.stat}</div>
                    <ul>{p.tips.filter(Boolean).map((t, i) => <li key={i}>{t}</li>)}</ul>
                  </article>
                ))}
              </div>

              <div className="grid2" style={{ marginTop: 18 }}>
                <div className="card pad">
                  <div className="eyebrow">Today&apos;s missions</div>
                  <ul className="mc-missions">
                    {todo.map((m) => (
                      <li key={m.id} className={done[m.id] ? "done" : ""}><button type="button" onClick={() => tick(m.id)} aria-pressed={!!done[m.id]} aria-label="Mark done">{done[m.id] ? "✓" : ""}</button><span>{m.text}</span></li>
                    ))}
                  </ul>
                  <p className="muted" style={{ fontSize: ".78rem", marginTop: 10 }}>Missions are EARLY&apos;s suggestions, not official Montra points. Real activity only: Montra discounts wash trading and linked wallets.</p>
                </div>
                <div className="card pad mc-discord">
                  <div className="eyebrow">Go deeper with the EARLY community</div>
                  <h3>Daily check-ins, creator amplification and alpha</h3>
                  <p className="muted">Check in daily, get feedback and reposts from other creators, and hear about new launches first.</p>
                  <a className="btn primary" href={LINKS.discord} target="_blank" rel="noopener noreferrer">Join the EARLY Discord ↗</a>
                </div>
              </div>
            </>
          )}
        </section>
      )}

      <section className="blk">
        <div className="sh"><div className="eyebrow">Build with EARLY</div><h2>Turn points into a project</h2></div>
        <div className="mc-build">
          <Link href="/incubator/elysium/launch"><span>📈</span><b>Launch a token</b><small>Stock meme, meme or utility on Montra</small></Link>
          <Link href="/incubator/genesis"><span>🎨</span><b>Genesis NFTs</b><small>Mint with a community on day one</small></Link>
          <Link href="/incubator/anvil"><span>⚒️</span><b>JPEG Anvil</b><small>Swap between your NFT and token</small></Link>
          <Link href="/incubator/olympus"><span>🏛️</span><b>Trade on Olympus</b><small>EARLY and incubated tokens</small></Link>
        </div>
      </section>

      <p className="muted" style={{ fontSize: ".76rem", margin: "0 0 30px" }}>Data comes from Montra&apos;s public airdrop API and is shown as-is. Retroactive figures are Montra&apos;s preliminary estimates. EARLY isn&apos;t affiliated with Montra, and nothing here promises any allocation.</p>
    </>
  );
}

export default function Page() {
  return <Suspense fallback={<section className="blk"><div className="empty">Loading…</div></section>}><Copilot /></Suspense>;
}
