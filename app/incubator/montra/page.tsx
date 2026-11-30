"use client";
/* EARLY Montra Copilot: a free check of where a wallet stands in each part of the 25% MONTRA airdrop, using Montra's own
   public airdrop API (CORS-open, read-only), plus actions built from Montra's published rules. No keys, no AI costs. */
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { isAddress } from "viem";
import { useAccount } from "wagmi";
import { LINKS } from "../_lib/config";

const API = "https://api.montramarkets.xyz/api/airdrop";
const AIRDROP = "https://montramarkets.xyz/airdrop";
const MONTRA_TOKEN = "https://montramarkets.xyz/token/0x063f7cc5339f92a5fd7baf3d22233044fda1f327";
const KALOS_MONTRA_POOL = "https://www.kalos.fun/swap/pools/0x50ee1bb0e0d244f1f57d2bd7381fc4e41a0bb06bf328dbdc91e7d83135d2183f";
const KALOS_NEW_POOL = "https://www.kalos.fun/swap/pools/new";
const LAST_KEY = "early-montra:last";
const ART = [
  { src: "/montra/early-montra-art-1.jpg", thumb: "/montra/montra-1.webp", name: "Hermes & the blue monster" },
  { src: "/montra/early-montra-art-2.jpg", thumb: "/montra/montra-2.webp", name: "The goddess & the grump" },
];

type Season = { points: string; trading: string; launching: string; levels: string; rank: number | null;
  next: { text: string } | null; top10?: { weeks: unknown[] } };
type Retro = { found: boolean; estimate: string; excluded: { title?: string } | null };
type Lps = { points: string; inRangeUsd: string };
type LpsAll = { totals?: { wallets: number } };
type Contrib = { points: string; approved: number };
type Top10 = { week: { week: number; of: number; endsAt: number }; rows: { token: string; symbol: string; image?: string }[] };
type Data = { season?: Season | null; retro?: Retro | null; lps?: Lps | null; lpsAll?: LpsAll | null; contrib?: Contrib | null; top10?: Top10 | null };
type Act = { label: string; href: string; note?: string };

const n = (s: string | number | null | undefined) => Number(s ?? 0);
const fmt = (v: string | number | null | undefined) => n(v).toLocaleString(undefined, { maximumFractionDigits: 0 });
const ext = (href: string) => /^https?:/.test(href);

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

type Part = { key: string; title: string; counts: string; on: boolean | null; stat: React.ReactNode; acts: Act[]; extra?: React.ReactNode };

function parts(d: Data): Part[] {
  const s = d.season, r = d.retro, l = d.lps, c = d.contrib, t = d.top10;
  const weeks = s?.top10?.weeks?.length ?? 0, lpWallets = d.lpsAll?.totals?.wallets;
  const daysLeft = t ? Math.max(0, Math.ceil((t.week.endsAt - Date.now()) / 86_400_000)) : null;
  return [
    {
      key: "retro", title: "Retroactive", counts: "Held, staked or traded HYPE/KNTQ, or used Elysium, before the snapshot.",
      on: r ? r.found : null,
      stat: r == null ? "Couldn't load" : r.excluded ? "Not eligible" : r.found ? <>~<b>{fmt(r.estimate)}</b> MONTRA <small>preliminary</small></> : "Not on the list",
      acts: [{ label: "See the criteria", href: AIRDROP }],
    },
    {
      key: "early", title: "Early adopters", counts: "Trading and launching on Montra this season.",
      on: s ? n(s.points) > 0 : null,
      stat: s == null ? "Couldn't load" : <><b>{fmt(s.points)}</b> pts{s.rank ? <> · #{fmt(s.rank)}</> : null}<small>trade {fmt(s.trading)} · launch {fmt(s.launching)} · levels {fmt(s.levels)}</small></>,
      acts: [{ label: "Launch a token (+100)", href: "/incubator/elysium/launch" }, { label: "Trade on Montra", href: "https://montramarkets.xyz/explore" }],
      extra: <p className="mc-alpha">🔒 Want exclusive private alpha on Elysium gems before they run? <a href={LINKS.discord} target="_blank" rel="noopener noreferrer">Join the EARLY Discord →</a></p>,
    },
    {
      key: "top10", title: "Top 10", counts: "Hold, trade or find early any of the top 10 Montra tokens.",
      on: s ? weeks > 0 : null,
      stat: <>{weeks ? <><b>{weeks}</b> week{weeks > 1 ? "s" : ""} counted</> : "Not in yet"}{daysLeft != null ? <small>this week ends in {daysLeft} day{daysLeft === 1 ? "" : "s"}</small> : null}</>,
      acts: [],
      extra: t ? <div className="mc-ten">{t.rows.slice(0, 10).map((x) => <a key={x.token} href={`https://montramarkets.xyz/token/${x.token}`} target="_blank" rel="noopener noreferrer">{x.image ? <img src={x.image} alt="" /> : null}${x.symbol}</a>)}</div> : null,
    },
    {
      key: "lps", title: "Liquidity", counts: "LP in MONTRA's pool (and pools past ~$500K market cap).",
      on: l ? n(l.points) > 0 || n(l.inRangeUsd) > 0 : null,
      stat: l == null ? "Couldn't load, try again" : <><b>{fmt(l.points)}</b> pts{lpWallets ? <small>only {lpWallets} wallets LP today: low competition</small> : null}</>,
      acts: [
        { label: "MONTRA pool (counts)", href: MONTRA_TOKEN, note: "Advanced: ask in Discord for a walkthrough" },
        { label: "Easy: Kalos MONTRA/HYPE", href: KALOS_MONTRA_POOL, note: "Earns trading fees, not Montra LP points" },
        { label: "Start an EARLY/HYPE pool", href: KALOS_NEW_POOL, note: "On Kalos: earns fees, deepens $EARLY trading" },
      ],
    },
    {
      key: "content", title: "Content & referrals", counts: "Original posts, threads, videos and real referrals.",
      on: c ? n(c.points) > 0 : null,
      stat: c == null ? "Couldn't load, try again" : <><b>{fmt(c.points)}</b> pts · {c.approved} approved</>,
      acts: [{ label: "Submit your post", href: AIRDROP }, { label: "Grab art to post ↓", href: "#art" }],
    },
  ];
}

/** Today's to-do, built from where the wallet stands. Ticks are saved in this browser, per wallet and day. */
function missions(d: Data): { id: string; text: string; href?: string }[] {
  const s = d.season, out: { id: string; text: string; href?: string }[] = [];
  if (s?.next?.text) out.push({ id: "next", text: `Next milestone: ${s.next.text}` });
  if (!n(s?.launching)) out.push({ id: "launch", text: "Launch a token today (+100 pts)", href: "/incubator/elysium/launch" });
  if (!s?.top10?.weeks?.length) out.push({ id: "top10", text: "Hold one Top 10 token you believe in for a day" });
  if (!n(s?.trading)) out.push({ id: "trade", text: "Make one real trade on Montra", href: "https://montramarkets.xyz/explore" });
  if (!n(d.contrib?.points)) out.push({ id: "post", text: "Post about a Montra project and submit it", href: AIRDROP });
  out.push({ id: "discord", text: "Check in on the EARLY Discord", href: LINKS.discord });
  return out.slice(0, 6);
}

function A({ a, className }: { a: Act; className?: string }) {
  return ext(a.href) ? <a className={className} href={a.href} target="_blank" rel="noopener noreferrer">{a.label}{!a.href.startsWith("#") ? " ↗" : ""}</a>
    : a.href.startsWith("#") ? <a className={className} href={a.href}>{a.label}</a> : <Link className={className} href={a.href}>{a.label} →</Link>;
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
    const [season, retro, lps, lpsAll, contrib, top10] = await Promise.all([
      get<Season>(`/wallets/${w}`), get<Retro>(`/retro/wallets/${w}`), get<Lps>(`/lps/wallets/${w}`), get<LpsAll>("/lps", 1), get<Contrib>(`/contributions/wallets/${w}`), get<Top10>("/top10"),
    ]);
    setData({ season, retro, lps, lpsAll, contrib, top10 }); setLoading(false);
  }, []);
  // Returning visitors: reopen the last wallet they checked.
  useEffect(() => { if (!wallet) { try { const last = localStorage.getItem(LAST_KEY); if (last && isAddress(last)) { setWallet(last); setInput(last); } } catch { /* private mode */ } } }, [wallet]);
  useEffect(() => { if (wallet) load(wallet); }, [wallet, load]);
  useEffect(() => { try { setDone(dayKey ? JSON.parse(localStorage.getItem(dayKey) ?? "{}") : {}); } catch { setDone({}); } }, [dayKey]);

  function check(w: string) {
    const a = w.trim().toLowerCase();
    if (!isAddress(a)) return;
    setWallet(a); setInput(a);
    try { localStorage.setItem(LAST_KEY, a); } catch { /* private mode */ }
    router.replace(`/incubator/montra?w=${a}`, { scroll: false });
  }
  function tick(id: string) {
    const next = { ...done, [id]: !done[id] };
    setDone(next);
    try { localStorage.setItem(dayKey, JSON.stringify(next)); } catch { /* private mode */ }
  }

  const list = data ? parts(data) : [];
  const todo = data ? missions(data) : [];
  const inCount = list.filter((p) => p.on).length;
  const share = data ? `My MONTRA airdrop check: ${inCount}/5 parts, ${fmt(data.season?.points)} Season 2 pts 🐦\n\nCheck yours free 👉 proofofreal.app/montra` : "";
  return (
    <>
      <section className="mc-hero">
        <div className="mc-hero-copy">
          <div className="eyebrow live"><i />Free · EARLY Montra Copilot</div>
          <h1>Max your<br /><span className="dim">MONTRA airdrop.</span></h1>
          <p className="lead">Paste a wallet. See all 5 parts of the 25% airdrop, and exactly what to do next.</p>
          <form className="mc-check" onSubmit={(e) => { e.preventDefault(); check(input); }}>
            <input className="inp mono" value={input} onChange={(e) => setInput(e.target.value)} placeholder="0x… wallet address" aria-label="Wallet address" />
            <button className="btn primary" type="submit" disabled={!isAddress(input.trim())}>Check</button>
            {address && <button className="btn" type="button" onClick={() => check(address)}>Use my wallet</button>}
          </form>
        </div>
        <div className="mc-hero-art" aria-hidden><img src="/montra/montra-1.webp" alt="" width={1100} height={814} /></div>
      </section>

      {wallet && (
        <section className="blk" style={{ paddingTop: 6 }}>
          {loading || !data ? <div className="empty">Reading Montra&apos;s airdrop data…</div> : (
            <>
              <div className="mc-sum">
                <div><b>{inCount}/5</b><span>parts you&apos;re in</span></div>
                <div><b>{fmt(data.season?.points)}</b><span>Season 2 pts</span></div>
                <div><b>{data.season?.rank ? `#${fmt(data.season.rank)}` : "—"}</b><span>rank</span></div>
                <a className="mc-share" href={`https://x.com/intent/post?text=${encodeURIComponent(share)}`} target="_blank" rel="noopener noreferrer"><b>Share ↗</b><span>post your result</span></a>
              </div>

              <div className="grid2 mc-top">
                <div className="card pad">
                  <div className="eyebrow">Today&apos;s to-do</div>
                  <ul className="mc-missions">
                    {todo.map((m) => (
                      <li key={m.id} className={done[m.id] ? "done" : ""}>
                        <button type="button" onClick={() => tick(m.id)} aria-pressed={!!done[m.id]} aria-label="Mark done">{done[m.id] ? "✓" : ""}</button>
                        <span>{m.href ? (ext(m.href) ? <a href={m.href} target="_blank" rel="noopener noreferrer">{m.text} ↗</a> : <Link href={m.href}>{m.text} →</Link>) : m.text}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="card pad mc-discord">
                  <img src="/montra/montra-2.webp" alt="" aria-hidden />
                  <div>
                    <div className="eyebrow">EARLY Discord</div>
                    <h3>Daily check-ins, creator boosts, private alpha</h3>
                    <a className="btn primary" href={LINKS.discord} target="_blank" rel="noopener noreferrer">Join free ↗</a>
                  </div>
                </div>
              </div>

              <div className="mc-parts">
                {list.map((p, i) => (
                  <article key={p.key} className={`mc-part ${p.on ? "earning" : ""}`}>
                    <div className="mc-part-head"><span className="mc-num">{i + 1}</span><div><b>{p.title}</b><small>{p.counts}</small></div><span className={`mc-chip ${p.on ? "earning" : ""}`}>{p.on == null ? "—" : p.on ? "In" : "Not yet"}</span></div>
                    <div className="mc-stat">{p.stat}</div>
                    {p.acts.length > 0 && <div className="mc-acts">{p.acts.map((a) => <div key={a.label}><A a={a} className="mc-act" />{a.note && <small>{a.note}</small>}</div>)}</div>}
                    {p.extra}
                  </article>
                ))}
              </div>
              <p className="muted" style={{ fontSize: ".76rem", marginTop: 10 }}>Real activity only: Montra discounts wash trading and linked wallets. To-dos are EARLY&apos;s suggestions, not official points.</p>
            </>
          )}
        </section>
      )}

      <section className="blk" id="art">
        <div className="sh"><div className="eyebrow">Art to share</div><h2>Post it, tag Montra, earn content points</h2></div>
        <div className="mc-art">
          {ART.map((a) => (
            <figure key={a.src}><img src={a.thumb} alt={a.name} loading="lazy" /><figcaption><span>{a.name}</span><a className="btn sm" href={a.src} download>Download</a></figcaption></figure>
          ))}
        </div>
      </section>

      <section className="blk">
        <div className="sh"><div className="eyebrow">Build with EARLY</div><h2>Turn points into a project</h2></div>
        <div className="mc-build">
          <Link href="/incubator/elysium/launch"><span>📈</span><b>Launch a token</b><small>Stock meme, meme or utility</small></Link>
          <Link href="/incubator/genesis"><span>🎨</span><b>Genesis NFTs</b><small>Mint with a community</small></Link>
          <Link href="/incubator/anvil"><span>⚒️</span><b>JPEG Anvil</b><small>Swap NFT ⇄ token</small></Link>
          <Link href="/incubator/olympus"><span>🏛️</span><b>Olympus</b><small>Trade EARLY tokens</small></Link>
        </div>
      </section>

      <p className="muted" style={{ fontSize: ".76rem", margin: "0 0 30px" }}>Data from Montra&apos;s public airdrop API. Retroactive numbers are Montra&apos;s preliminary estimates. EARLY isn&apos;t affiliated with Montra; nothing here promises an allocation.</p>
    </>
  );
}

export default function Page() {
  return <Suspense fallback={<section className="blk"><div className="empty">Loading…</div></section>}><Copilot /></Suspense>;
}
