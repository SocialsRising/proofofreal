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
const CONTRIBUTE = "https://montramarkets.xyz/airdrop/contribute?tab=mine";
const EARLY_TRADE = "https://montramarkets.xyz/token/0x2a67aee95a8e28307d720685cf3e8b0ab10284a5";
// Montra's own pools on Uniswap's app (Elysium), each with an "Add liquidity" button.
const UNI_MONTRA_KNTQ = "https://app.uniswap.org/explore/pools/elysium/0x3e373dfe40db272433dca58527abac38dbd7acb0b6c92090c202a1eac7272a1d";
const UNI_EARLY_HYPE = "https://app.uniswap.org/explore/pools/elysium/0xf74349b9e558806acbf5e4e9e3c3668c20ad2e10622392eb5c317f385205f025";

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

/** Content ideas for Montra's Contribute part: quote an official post (or explain a Montra page) in your own way, then submit it. */
type Idea = { title: string; href: string; angle: string; by?: string };
const IDEA_POSTS: Idea[] = [
  { title: "MONTRA staking", href: "https://x.com/MontraXYZ/status/2128170833197854758", angle: "Explain staking in 3 steps and what you'd do with the rewards." },
  { title: "The airdrop breakdown", href: "https://x.com/MontraXYZ/status/2126752937204457919", angle: "Walk through the 5 parts with your own numbers from the Copilot above." },
  { title: "First Elysium-native listing on Hyperliquid", href: "https://x.com/MontraXYZ/status/2124906512195993898", angle: "Why it matters for Elysium, in your words or a quick graphic." },
  { title: "Spinor's podcast appearance", href: "https://x.com/MontraXYZ/status/2124582171637952520", angle: "Pull the 3 lines that stuck with you; a clip or quote card works great." },
  { title: "NVDA and ANT stock pairs", href: "https://x.com/MontraXYZ/status/2120659282353922352", angle: "Stocks on Montra: a chart, meme or your favorite pair and why." },
  { title: "Potential new trends on Montra", href: "https://x.com/spinor_/status/2127527070821704039", by: "@spinor_", angle: "Pick the trend you'd bet on and make the case." },
];
const IDEA_PAGES: Idea[] = [
  { title: "How to launch a Montra token", href: "https://montramarkets.xyz/launch", angle: "Screen-record a launch start to finish, or a 4-step graphic." },
  { title: "What you hold that pays you", href: "https://montramarkets.xyz/portfolio", angle: "Show your portfolio breakdown (blur the amounts if you like)." },
  { title: "New interesting tokens daily", href: "https://montramarkets.xyz/", angle: "A daily \"3 tokens I'm watching\" post or thread." },
  { title: "Buybacks", href: "https://montramarkets.xyz/buyback", angle: "Visualize the buybacks: what they are and where they go." },
  { title: "Airdrop leaderboard", href: "https://montramarkets.xyz/airdrop", angle: "Make a leaderboard visual or share where you rank and how." },
  { title: "Builder program", href: "https://montramarkets.xyz/builders", angle: "Who should build on Montra, and what you'd build." },
];
const quoteUrl = (i: Idea) => `https://x.com/intent/post?url=${encodeURIComponent(i.href)}`;

function IdeasPop({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k);
    const o = document.body.style.overflow; document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", k); document.body.style.overflow = o; };
  }, [onClose]);
  const row = (i: Idea, post: boolean) => (
    <li key={i.href}>
      <div><b>{i.title}</b>{i.by && <small className="mc-by">{i.by}</small>}<p>{i.angle}</p></div>
      <div className="mc-idea-btns">
        <a className="btn sm" href={i.href} target="_blank" rel="noopener noreferrer">{post ? "View post" : "Open"} ↗</a>
        <a className="btn sm primary" href={quoteUrl(i)} target="_blank" rel="noopener noreferrer">{post ? "Quote it" : "Post about it"} ↗</a>
      </div>
    </li>
  );
  return (
    <div className="mc-pop" role="dialog" aria-modal aria-label="Content ideas" onClick={onClose}>
      <div className="mc-ideas" onClick={(e) => e.stopPropagation()}>
        <button className="mc-x" type="button" onClick={onClose} aria-label="Close">×</button>
        <div className="eyebrow">Content &amp; referrals · Montra airdrop</div>
        <h3>Make it yours, then submit it</h3>
        <ol className="mc-ideas-steps">
          <li><b>1</b><span>Pick a post or page below</span></li>
          <li><b>2</b><span>Quote it with <em>your</em> angle: a breakdown, graphic, video or meme</span></li>
          <li><b>3</b><span>Submit the link on Montra&apos;s Contribute page</span></li>
        </ol>
        <div className="mc-ideas-body">
          <div className="eyebrow">Montra posts to quote</div>
          <ul className="mc-ideas-list">{IDEA_POSTS.map((i) => row(i, true))}</ul>
          <div className="eyebrow">Montra pages to break down</div>
          <ul className="mc-ideas-list">{IDEA_PAGES.map((i) => row(i, false))}</ul>
        </div>
        <div className="mc-ideas-foot">
          <p>Original takes count; copy-paste doesn&apos;t. Tag @MontraXYZ and @socialsrising.</p>
          <a className="btn primary sm" href={CONTRIBUTE} target="_blank" rel="noopener noreferrer">Submit on Contribute ↗</a>
        </div>
      </div>
    </div>
  );
}

type Part = { key: string; title: string; counts: string; on: boolean | null; stat: React.ReactNode; acts: Act[]; extra?: React.ReactNode };

function parts(d: Data, openIdeas: () => void): Part[] {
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
      acts: [{ label: "Launch a token (+100)", href: "/incubator/elysium/launch" }, { label: "Trade $EARLY on Montra", href: EARLY_TRADE }],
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
      key: "lps", title: "Liquidity", counts: "Add liquidity to MONTRA's pool and Montra token pools.",
      on: l ? n(l.points) > 0 || n(l.inRangeUsd) > 0 : null,
      stat: l == null ? "Couldn't load, try again" : <><b>{fmt(l.points)}</b> pts{lpWallets ? <small>only {lpWallets} wallets LP today: low competition</small> : null}</>,
      acts: [
        { label: "Add LP: MONTRA/KNTQ", href: UNI_MONTRA_KNTQ, note: "Counts for LP points every day" },
        { label: "Add LP: EARLY/HYPE", href: UNI_EARLY_HYPE },
      ],
    },
    {
      key: "content", title: "Content & referrals", counts: "Original posts, threads, videos and real referrals.",
      on: c ? n(c.points) > 0 : null,
      stat: c == null ? "Couldn't load, try again" : <><b>{fmt(c.points)}</b> pts · {c.approved} approved</>,
      acts: [{ label: "Submit your content", href: CONTRIBUTE }],
      extra: <button type="button" className="mc-ideas-btn" onClick={openIdeas}>🎬 Need an idea? 12 Montra posts and pages to quote →</button>,
    },
  ];
}

/** Today's to-do, built from where the wallet stands. Ticks are saved in this browser, per wallet and day. */
function missions(d: Data): { id: string; text: string; href?: string }[] {
  const s = d.season, out: { id: string; text: string; href?: string }[] = [];
  if (s?.next?.text) out.push({ id: "next", text: `Next milestone: ${s.next.text}` });
  if (!n(s?.launching)) out.push({ id: "launch", text: "Launch a token today (+100 pts)", href: "/incubator/elysium/launch" });
  if (!s?.top10?.weeks?.length) out.push({ id: "top10", text: "Hold one Top 10 token you believe in for a day" });
  if (!n(s?.trading)) out.push({ id: "trade", text: "Make one real trade on Montra", href: EARLY_TRADE });
  if (!n(d.contrib?.points)) out.push({ id: "post", text: "Post about a Montra project and submit it", href: CONTRIBUTE });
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
  const [pop, setPop] = useState(false);
  const [ideas, setIdeas] = useState(false);
  const openIdeas = useCallback(() => { setPop(false); setIdeas(true); }, []);
  const closeIdeas = useCallback(() => setIdeas(false), []);
  const dayKey = wallet ? `early-montra:${wallet}:${new Date().toISOString().slice(0, 10)}` : "";

  const load = useCallback(async (w: string) => {
    setLoading(true); setData(null);
    const [season, retro, lps, lpsAll, contrib, top10] = await Promise.all([
      get<Season>(`/wallets/${w}`), get<Retro>(`/retro/wallets/${w}`), get<Lps>(`/lps/wallets/${w}`), get<LpsAll>("/lps", 1), get<Contrib>(`/contributions/wallets/${w}`), get<Top10>("/top10"),
    ]);
    setData({ season, retro, lps, lpsAll, contrib, top10 }); setLoading(false);
    // A one-time "results are in" card per wallet and day, with the EARLY Discord invite.
    try { const k = `early-montra-pop:${w}:${new Date().toISOString().slice(0, 10)}`; if (!sessionStorage.getItem(k)) { sessionStorage.setItem(k, "1"); setPop(true); } } catch { setPop(true); }
  }, []);
  // Every visit starts fresh: a ?w= link opens that wallet once, then the address leaves the URL so a refresh is blank.
  useEffect(() => { if (params.get("w")) router.replace("/incubator/montra", { scroll: false }); }, [params, router]);
  useEffect(() => { if (wallet) load(wallet); }, [wallet, load]);
  useEffect(() => { try { setDone(dayKey ? JSON.parse(localStorage.getItem(dayKey) ?? "{}") : {}); } catch { setDone({}); } }, [dayKey]);

  function check(w: string) {
    const a = w.trim().toLowerCase();
    if (!isAddress(a)) return;
    setWallet(a); setInput(a);
  }
  function tick(id: string) {
    const next = { ...done, [id]: !done[id] };
    setDone(next);
    try { localStorage.setItem(dayKey, JSON.stringify(next)); } catch { /* private mode */ }
  }

  const list = data ? parts(data, openIdeas) : [];
  const todo = data ? missions(data) : [];
  const inCount = list.filter((p) => p.on).length;
  const share = data ? `My MONTRA airdrop check: ${inCount}/5 parts, ${fmt(data.season?.points)} Season 2 pts 🐦\n\nCheck yours free 👉 proofofreal.app/montra` : "";
  return (
    <>
      {ideas && <IdeasPop onClose={closeIdeas} />}
      {pop && data && (
        <div className="mc-pop" role="dialog" aria-modal aria-label="Your results" onClick={() => setPop(false)}>
          <div className="mc-pop-card" onClick={(e) => e.stopPropagation()}>
            <img src="/montra/montra-2.webp" alt="" />
            <div>
              <h3>Your airdrop check is ready 🐦</h3>
              <p><b>{inCount}/5</b> parts · <b>{fmt(data.season?.points)}</b> Season 2 pts. Your to-do list is below.</p>
              <p className="muted">Want private alpha on Elysium gems and creators boosting your posts? Join the EARLY Discord.</p>
              <div className="mc-pop-ctas">
                <a className="btn primary" href={LINKS.discord} target="_blank" rel="noopener noreferrer">Join the Discord ↗</a>
                <button className="btn" onClick={() => setPop(false)}>See my results</button>
              </div>
            </div>
          </div>
        </div>
      )}
      <section className="mc-banner">
        <img src="/montra/montra-hero.webp" alt="EARLY AI Copilot: Montra Airdrop Optimizer is live" width={1600} height={900} fetchPriority="high" />
        <div className="mc-banner-bar">
          <h1 className="mc-sr">Montra Airdrop Copilot</h1>
          <p>Paste a wallet: see all 5 parts of the 25% MONTRA airdrop and what to do next.</p>
          <div className="mc-trust"><span>✓ Free</span><span>✓ Read-only, never asks to sign</span><span>✓ Montra&apos;s own data</span></div>
          <form className="mc-check" onSubmit={(e) => { e.preventDefault(); check(input); }}>
            <input className="inp mono" value={input} onChange={(e) => setInput(e.target.value)} placeholder="0x… wallet address" aria-label="Wallet address" />
            <button className="btn primary" type="submit" disabled={!isAddress(input.trim())}>Check my airdrop</button>
            {address && <button className="btn" type="button" onClick={() => check(address)}>Use my wallet</button>}
          </form>
        </div>
      </section>

      <button type="button" className="mc-ideas-strip" onClick={openIdeas}>
        <span aria-hidden>🎬</span>
        <span><b>Earn Contribute points with content</b><small>12 Montra posts and pages to quote in your own way, then submit</small></span>
        <span className="go">Get ideas →</span>
      </button>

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

      <section className="blk mc-buildwrap">
        <img className="mc-build-art" src="/montra/montra-1.webp" alt="" aria-hidden width={1100} height={814} loading="lazy" />
        <div>
        <div className="sh"><div className="eyebrow">Build with EARLY</div><h2>Turn experiments into $MONTRA airdrop</h2></div>
        <div className="mc-build">
          <Link href="/incubator/elysium/launch"><span>🚀</span><b>Launch MONTRA Paired AI</b><small>+100 pts a launch, and your token rides with $MONTRA</small></Link>
          <Link href="/incubator/genesis"><span>🎨</span><b>Genesis NFTs</b><small>Mint with a community</small></Link>
          <Link href="/incubator/anvil"><span>⚒️</span><b>JPEG Anvil</b><small>Swap NFT ⇄ token</small></Link>
          <a href={EARLY_TRADE} target="_blank" rel="noopener noreferrer"><span>🐦</span><b>Buy higher $EARLY tiers</b><small>1M / 5M / 10M / 20M / 30M: more premium Discord perks ↗</small></a>
        </div>
        </div>
      </section>

      <p className="muted" style={{ fontSize: ".76rem", margin: "0 0 30px" }}>Data from Montra&apos;s public airdrop API. Retroactive numbers are Montra&apos;s preliminary estimates. EARLY isn&apos;t affiliated with Montra; nothing here promises an allocation.</p>
    </>
  );
}

export default function Page() {
  return <Suspense fallback={<section className="blk"><div className="empty">Loading…</div></section>}><Copilot /></Suspense>;
}
