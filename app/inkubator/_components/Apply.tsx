"use client";
/* Crack Card application: X name and main wallet, then extra bonuses, post, paste the link. The result stays in this browser. */
import { useEffect, useState } from "react";
import { useAccount } from "wagmi";
import { signMessage } from "wagmi/actions";
import type { View } from "../_lib/apply";
import { api, beacon, compact, invitedBy, plainError, usd } from "../_lib/client";
import { HOLDINGS, LINKS, MINT_TEXT, PATH, SITE, X_TAG, applyClosed, short } from "../_lib/config";
import { walletMessage } from "../_lib/message";
import { stage, BOOSTS, MAX, MAX_BOOST, MAX_EXTRA_CREDIT, MAX_PAST, PAST_EACH, PAST_MAX, boostScore, holdingScore, type Boost, type BoostKey, type PastState } from "../_lib/score";
import { inkWagmi } from "../_lib/wagmi";
import { Card } from "./Card";
import { Countdown } from "./Countdown";
import { Fissure } from "./Fissure";
import { Quests } from "./Quests";
import { title } from "../_lib/cracks";
import { useOpenWallet } from "./Wallet";

const SAVED = "inkb-pass";
type Saved = { key: string; x: string };
const read = (): Saved | null => { try { const s = JSON.parse(localStorage.getItem(SAVED) ?? "null"); return s?.key && s?.x ? s : null; } catch { return null; } };
const write = (s: Saved | null) => { try { if (s) localStorage.setItem(SAVED, JSON.stringify(s)); else localStorage.removeItem(SAVED); } catch {} };

const pts = (n: number) => String(Math.round(n * 10) / 10);
const years = (t: number) => { const y = (Date.now() - t) / 31_557_600_000; return y >= 1 ? `${Math.floor(y)} ${Math.floor(y) === 1 ? "year" : "years"} old` : "Under a year old"; };
const plural = (n: number, one: string) => `${pts(n)} ${one}${n === 1 ? "" : "s"}`;
const boostText = (k: BoostKey, b: Boost) => b.s === "ok" ? `${k === "pump" && !b.w.startsWith("0x") ? (b.pump ? "Pump.fun trades found. " : "Active wallet, but no Pump.fun trades found. ") : ""}Added ${plural(boostScore(k, b), "point")}`
  : { empty: "No activity on this wallet yet", used: "Already used. Each field needs its own wallet", unchecked: "Couldn't check it. Save again in a minute", saved: "Names don't earn points. Use your Fomo wallet" }[b.s];
const PAST_TEXT: Record<PastState, string> = { ok: `counts, ${PAST_EACH} points`, missing: "we can't see it, so check it's public", author: "it's from another account", topic: "it doesn't mention Ink", new: "it's newer than your scan" };
const ASKS = [
  { key: "joke", label: "Your best joke", hint: "" },
  { key: "story", label: "Your worst trade ever", hint: "What happened?" },
  { key: "idea", label: "A degen game you'd build on Ink", hint: "" },
  { key: "notes", label: "Anything else we should know?", hint: "" },
] as const;
type Asks = Record<(typeof ASKS)[number]["key"], string>;
const NONE: Asks = { joke: "", story: "", idea: "", notes: "" };

/** The bonus for each project we look for in the main wallet. */
const BLUE = HOLDINGS.filter((h) => h.max >= 5), ALSO = HOLDINGS.filter((h) => h.max < 5);

function Part({ name, got, max, children }: { name: string; got: number; max: number; children: React.ReactNode }) {
  return (
    <li className="part">
      <div className="part-top"><b>{name}</b><span className="num">{pts(got)} <i>of {max}</i></span></div>
      <div className="meter" aria-hidden><span style={{ width: `${Math.min(100, (got / max) * 100)}%` }} /></div>
      <div className="part-note">{children}</div>
    </li>
  );
}

/** Makes the public card behind someone's personal link. keepalive lets it finish while X opens. */
const publish = (saved: Saved | null, code: string) => { if (saved && !code) void fetch("/api/inkubator/card", { method: "POST", keepalive: true, headers: { "content-type": "application/json" }, body: JSON.stringify({ ...saved, share: true }) }).catch(() => {}); };

function SaveCard({ who, score, saved, share, code }: { who: string; score: number; saved: Saved | null; share: string; code: string }) {
  const [file, setFile] = useState<File | null>(null), [busy, setBusy] = useState(false), [note, setNote] = useState("");
  // Phones can hand the picture straight to X, Photos or a chat. Fetching it early keeps the tap inside the browser's time limit.
  const phone = typeof navigator !== "undefined" && !!navigator.canShare && matchMedia("(pointer: coarse)").matches;
  async function get() {
    const r = await fetch("/api/inkubator/card", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(saved) });
    if (!r.ok) throw new Error(((await r.json().catch(() => null)) as { error?: string } | null)?.error ?? "We couldn't draw your card. Try again.");
    const f = new File([await r.blob()], `inkubator-card-${who}-${score}.png`, { type: "image/png" });
    setFile(f); return f;
  }
  useEffect(() => { if (phone && saved) get().catch(() => {}); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  async function save() {
    setBusy(true); setNote("");
    try {
      const f = file ?? await get();
      if (phone && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f] }); }
      else { const a = document.createElement("a"); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); setNote("Saved. Add it to your post."); }
    } catch (e) { const n = (e as Error).name; if (n === "NotAllowedError") setNote("Your card is ready. Tap again to share it."); else if (n !== "AbortError") setNote((e as Error).message); }
    setBusy(false);
  }
  return <div className="cc-act">
    <button type="button" className="btn line small" onClick={() => void save()} disabled={busy}>{busy ? "Drawing…" : phone ? "Share my card" : "Save my card"}</button>
    {!code && <button type="button" className="btn text small" onClick={() => { publish(saved, code); navigator.clipboard.writeText(share).then(() => setNote("Link copied. It shows your card."), () => window.prompt("Copy your link", share)); }}>Copy my card link</button>}
    {note && <p className="fine" role="status">{note}</p>}
  </div>;
}

export function Apply() {
  const [app, setApp] = useState<View | null>(null), [saved, setSaved] = useState<Saved | null>(null);
  const [handle, setHandle] = useState(""), [url, setUrl] = useState(""), [wallet, setWallet] = useState(""), [paste, setPaste] = useState<string | null>(null), [went, setWent] = useState(false);
  const [boost, setBoost] = useState<Partial<Record<BoostKey, string>>>({}), [asks, setAsks] = useState<Asks>(NONE), [past, setPast] = useState(""), [ref, setRef] = useState("");
  const [closed, setClosed] = useState(false), [busy, setBusy] = useState(""), [err, setErr] = useState<{ at: string; m: string } | null>(null);
  const { address, connector } = useAccount(), openWallet = useOpenWallet();

  const show = (a: View) => { setApp(a); setAsks({ joke: a.joke, story: a.story, idea: a.idea, notes: a.notes }); setPast(a.past.map((p) => `https://x.com/${a.h}/status/${p.id}`).join("\n")); setRef(a.ref); setBoost(Object.fromEntries(BOOSTS.map((b) => [b.key, a.boosts[b.key]?.w ?? ""]))); };
  useEffect(() => {
    beacon("view"); setRef(invitedBy()); setClosed(applyClosed());
    const s = read();
    if (!s) return;
    setBusy("load");
    api<{ app: View | null }>("status", s).then((r) => { if (r.app) { setSaved(s); show(r.app); if (!r.app.wallet && !r.app.in) { setApp(null); setHandle(r.app.h); } } else { setHandle(s.x); write(null); } }).catch(() => { setSaved(s); setHandle(s.x); }).finally(() => setBusy(""));
  }, []);

  useEffect(() => { if (address) setWallet((w) => w || address); }, [address]);

  async function run(at: string, f: () => Promise<void>) {
    setBusy(at); setErr(null);
    try { await f(); } catch (e) { setErr({ at, m: (e as Error).name === "Error" ? (e as Error).message : plainError(e) }); }
    setBusy("");
  }
  async function save(extra: { x?: string; wallet?: string; sig?: string; issued?: string } = {}) {
    const x = extra.x ?? app?.h ?? handle;
    const r = await api<{ key: string; app: View }>("apply", { key: saved?.key, x, wallet: extra.wallet ?? app?.wallet ?? "", sig: extra.sig, issued: extra.issued, boosts: boost, past, ...asks, ref });
    const s = { key: r.key, x: r.app.h };
    write(s); setSaved(s); show(r.app);
  }
  const sign = () => run("wallet", async () => {
    if (!app || !address || !connector) return;
    const issued = new Date().toISOString();
    const sig = await signMessage(inkWagmi, { account: address, connector: connector as never, message: walletMessage(app.h, address, issued) });
    await save({ wallet: address, sig, issued }); setPaste(null);
  });
  const reset = () => { write(null); setSaved(null); setApp(null); setHandle(""); setWallet(address ?? ""); setPaste(null); setWent(false); setUrl(""); setBoost({}); setAsks(NONE); setPast(""); setRef(invitedBy()); setErr(null); };
  // The personal link shows this person's own card on X. If someone else claims the account too, use the plain page.
  const mine = app && !app.code ? `${SITE}${PATH}/card/${app.h}/${app.total}` : `${SITE}${PATH}`;
  const oops = (at: string) => err?.at === at && <p className="err" role="alert">{err.m}</p>;

  const text = app ? `My Ink Credit Score is ${app.total}\n\nI'm applying for the free Crack Card mint by @${X_TAG} on Ink.\n\nApply before Saturday 4 PM PST below\n${mine}${app.code ? `\n\n${app.code}` : ""}` : "";
  const changed = app ? BOOSTS.filter((b) => (boost[b.key] ?? "").trim() !== (app.boosts[b.key]?.w ?? "")).length > 0 || ASKS.some((q) => asks[q.key].trim() !== app[q.key]) || past.trim() !== app.past.map((p) => `https://x.com/${app.h}/status/${p.id}`).join("\n") || ref.trim().replace(/^@/, "") !== app.ref : false;

  const tradeFields = (at: string) => BOOSTS.map((b) => { const got = app?.boosts[b.key], same = got && got.w === (boost[b.key] ?? "").trim(); return (
    <div key={b.key}>
      <label htmlFor={`${at}-${b.key}`}>{b.name}</label>
      <input id={`${at}-${b.key}`} value={boost[b.key] ?? ""} onChange={(e) => setBoost({ ...boost, [b.key]: e.target.value })} placeholder={b.hint} autoComplete="off" autoCapitalize="none" spellCheck={false} />
      {same && <span className={`fine ${got.s === "ok" ? "good" : ""}`}>{boostText(b.key, got)}</span>}
    </div>); });
  const refField = (id: string) => <div><label htmlFor={id}>Who referred you?</label><input id={id} value={ref} onChange={(e) => setRef(e.target.value)} placeholder="Their X name" autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={60} /></div>;

  return (<>
    <section className={`pass ${app ? "scanned" : ""}`} id="apply">
      <Fissure />
      {!app && <div className="pass-top">
        <h1>What&apos;s your Ink Credit Score?</h1>
        <p className="lead">Find out in seconds, then apply for the Crack Card, the free mint from Inkubator. <a href="#vision">Read the vision</a></p>
      </div>}
      <div className="pass-card"><Card score={app ? app.total : null} busy={busy === "scan" || busy === "load"} who={app?.h} pic={app?.avatar} title={app ? title(app.parts) : undefined} />{app ? <SaveCard key={`${app.h}${app.total}`} who={app.h} score={app.total} saved={saved} share={mine} code={app.code} /> : !closed && <Countdown onEnd={() => setClosed(true)} />}</div>
      <div className="pass-main slip">
        {!app ? <>
          {closed ? <p><b>Applications are closed.</b> Picked wallets mint for free on OpenSea {MINT_TEXT}. Join the <a href={LINKS.discord} target="_blank" rel="noopener noreferrer" onClick={() => beacon("discord_click")}>Discord</a> for news.</p> :
          <form className="scan" onSubmit={(e) => { e.preventDefault(); void run("scan", () => save({ x: handle, wallet: wallet.trim() })); }}>
            <div><label htmlFor="x-handle">Your X handle</label><input id="x-handle" className="tall" value={handle} onChange={(e) => setHandle(e.target.value)} placeholder="@inkonchain" autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={60} /></div>
            <div>
              <label htmlFor="main-wallet">Your main wallet <i>Your card gets minted here</i></label>
              <div className="scan-row">
                <input id="main-wallet" className="tall" value={wallet} onChange={(e) => setWallet(e.target.value)} placeholder="0x…" autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={60} />
                {(!address || wallet.trim().toLowerCase() !== address.toLowerCase()) && <button type="button" className="btn line tall" onClick={() => (address ? setWallet(address) : openWallet())}>{address ? "Use connected" : "Connect"}</button>}
              </div>
            </div>
            <div>
              <p><b>Bonus for holding $100 or more</b></p>
              <ul className="bags">{BLUE.map((h) => <li key={h.key}><b>{h.name}</b><span>+{h.max}</span></li>)}</ul>
              <p className="fine">{BLUE.filter((h) => h.nft).map((h) => h.name).join(" and ")} NFTs count too. {ALSO.map((h) => h.name).join(" and ")} add {ALSO[0].max} each.</p>
            </div>
            <details className="step extra">
              <summary><h2>Extra bonuses</h2><span className="num"><i>Optional, up to {MAX_BOOST}</i></span></summary>
              <div className="pair">{tradeFields("s")}{refField("s-ref")}</div>
            </details>
            <button className="btn main big" disabled={!!busy}>{busy === "scan" ? "Pulling your file…" : "Get my score"}</button>
            {oops("scan")}
            <p className="fine">Your wallet stays private. Applying doesn&apos;t guarantee a mint spot. Once you apply, your X name and points show on the leaderboard.</p>
          </form>}
        </> : <>
          <div className="who">
            <div>
              <h1 className="who-name">{app.in ? "Your application is in" : `Your Ink Credit Score is ${app.total}`}</h1>
              <p className="soft">{app.in ? <>@{app.h} is number {app.rank ?? "?"} of {app.of ?? "?"} with {app.standing?.total ?? app.total} points.{!closed && " Quests move you up."}</> : closed ? "Applications are closed." : <><b className="tier">{stage(app.total).name}.</b> {stage(app.total).line}</>}</p>
            </div>
          </div>
          {!app.in && !closed && <ol className="steps" aria-label="Your application">
            <li className="done">Score</li>
            <li className={went ? "done" : "now"} aria-current={went ? undefined : "step"}><a href="#post">Post on X</a></li>
            <li className={went ? "now" : ""} aria-current={went ? "step" : undefined}><a href="#post-link">Send your link</a></li>
          </ol>}

          {app.in && (
            <div className="next">
              <h2>What&apos;s next</h2>
              <ol>
                <li><div><b>Join the Discord</b><span className="soft">Mint news and updates go there first.</span></div><a className="btn main small" href={LINKS.discord} target="_blank" rel="noopener noreferrer" onClick={() => beacon("discord_click")}>Join Discord</a></li>
                <li><div><b>Climb the leaderboard</b><span className="soft">Quests and friends add points to your rank.</span></div><a className="btn line small" href="#quests">See quests</a></li>
                <li><div><b>Mint on OpenSea</b><span className="soft">Free for picked wallets. {LINKS.opensea ? "" : `Opens ${MINT_TEXT}.`}</span></div>{LINKS.opensea && <a className="btn line small" href={LINKS.opensea} target="_blank" rel="noopener noreferrer" onClick={() => beacon("mint_click")}>Open the mint</a>}</li>
              </ol>
            </div>
          )}

          <div className="part">
            <div className="part-top"><b>Ink holdings</b><span className="num">{pts(app.parts.hold)} <i>of {MAX.hold}</i></span></div>
            <ul className="bags six">{(app.hold.length ? app.hold : HOLDINGS.map((h) => ({ ...h, usd: 0, nfts: 0, has: false }))).map((h) => { const got = holdingScore(h); return <li key={h.key} className={got ? "on" : ""}><b>{h.name}</b><span>{got ? `+${pts(got)}` : `0 of ${h.max}`}</span><i>{h.nfts ? plural(h.nfts, "NFT") : h.has ? (h.usd == null ? "Held" : usd(h.usd)) : "Not held"}</i></li>; })}</ul>
            {app.parts.hold < MAX.hold && <div className="part-note">Full points at $100 or an NFT, half at $10.</div>}
          </div>
          <ul className="parts">
            <Part name="X account" got={app.parts.x} max={MAX.x}>{[app.x.created && years(app.x.created), app.x.followers != null && `${compact(app.x.followers)} followers`, app.x.posts != null && `${compact(app.x.posts)} posts`].filter(Boolean).join(", ")}{app.x.followers == null && `${app.x.created ? ". " : ""}${app.in ? "We couldn't read your follower count" : app.x.created ? "Your followers get counted when you post" : "We can't read this profile yet. Check the spelling. If it's right, your post fills this in"}`}</Part>
            <Part name="Ethos" got={app.parts.ethos} max={MAX.ethos}>{app.ethos == null ? <>No Ethos profile found. <a href="https://app.ethos.network" target="_blank" rel="noopener noreferrer">Make one on Ethos</a></> : `Credibility score ${app.ethos.toLocaleString("en-US")}`}</Part>
            <Part name="Ink activity" got={app.parts.ink} max={MAX.ink}>{app.ink ? `${app.ink.txs === 1 ? "1 transaction" : `${compact(app.ink.txs)} transactions`}${app.ink.since ? `, active for over ${app.ink.since === 365 ? "a year" : `${app.ink.since} days`}` : ""}` : "Add your main wallet below"}</Part>
            <Part name="Trading apps" got={app.parts.boost} max={MAX_BOOST}>{BOOSTS.filter((b) => app.boosts[b.key]).map((b) => `${b.name} ${app.boosts[b.key]!.s === "ok" ? pts(boostScore(b.key, app.boosts[b.key])) : app.boosts[b.key]!.s === "saved" ? "saved" : "0"}`).join(", ") || "Pump.fun, Fomo and OpenSea"}</Part>
            <Part name="Past Ink posts" got={app.parts.past} max={MAX_PAST}>{app.past.length ? `${app.past.filter((p) => p.s === "ok").length} of ${app.past.length} count` : "Things you already posted about Ink"}</Part>
          </ul>

          {!closed && (!app.signed || paste !== null || (address && address.toLowerCase() !== app.wallet)) && <div className="step" id="wallet">
            <h2>{!app.wallet ? "Add your main wallet" : app.signed ? "Use a different wallet?" : app.taken ? "Verify your wallet" : "Verify your wallet (optional)"}</h2>
            <p className={app.taken && !app.signed ? "err" : "soft"}>{!app.wallet ? "Someone else proved the wallet you entered is theirs. Add yours to get its points back."
              : app.taken && !app.signed ? `Another application already uses ${short(app.wallet)}. If it's yours, verify it. If not, use a different one.`
              : address && address.toLowerCase() !== app.wallet ? `You applied with ${short(app.wallet)}, but ${short(address)} is connected. Signing switches to the connected one.`
              : `Prove ${short(app.wallet)} is yours, so nobody else can apply with it. Signing is free and sends no transaction.`}</p>
            <div className="step-row">
              {address ? <button type="button" className="btn line" onClick={sign} disabled={!!busy}>{busy === "wallet" ? "Check your wallet…" : `Sign with ${short(address)}`}</button> : <button type="button" className="btn line" onClick={openWallet}>Connect to verify</button>}
              {paste === null && <button type="button" className="btn text" onClick={() => setPaste("")}>{app.wallet ? "Change wallet" : "Paste an address"}</button>}
            </div>
            {paste !== null && (
              <form className="scan-row" onSubmit={(e) => { e.preventDefault(); void run("wallet", async () => { await save({ wallet: paste.trim() }); setPaste(null); }); }}>
                <input value={paste} onChange={(e) => setPaste(e.target.value)} placeholder="0x…" aria-label="Your main wallet address" autoComplete="off" autoCapitalize="none" spellCheck={false} />
                <button className="btn line" disabled={!paste.trim() || !!busy}>Save wallet</button>
              </form>
            )}
            {oops("wallet")}
          </div>}

          {!closed && <details className="step">
            <summary><h2>Extra bonuses</h2><span className="num">{pts(app.parts.boost + app.parts.past)} <i>of {MAX_EXTRA_CREDIT}</i></span></summary>
            <form className="boosts" onSubmit={(e) => { e.preventDefault(); void run("boost", () => save()); }}>
              <p className="soft">Not holding much on Ink? Earn points here instead. It&apos;s all optional.</p>
              <div>
                <label htmlFor="b-past">Links to your past posts about Ink <i>{PAST_EACH} points each, up to {PAST_MAX}</i></label>
                <textarea id="b-past" rows={3} maxLength={600} value={past} onChange={(e) => setPast(e.target.value)} placeholder="https://x.com/you/status/…" spellCheck={false} />
                {app.past.map((p, i) => <span key={p.id} className={`fine ${p.s === "ok" ? "good" : ""}`}>Link {i + 1}: {PAST_TEXT[p.s]}</span>)}
              </div>
              <div className="pair">{tradeFields("b")}{refField("b-ref")}</div>
              <p className="soft">Our team reads the answers below. They don&apos;t add points, but a good one can help when we pick.</p>
              {ASKS.map((q) => <div key={q.key}><label htmlFor={`b-${q.key}`}>{q.label}</label><textarea id={`b-${q.key}`} rows={2} maxLength={280} value={asks[q.key]} onChange={(e) => setAsks({ ...asks, [q.key]: e.target.value })} placeholder={q.hint} /></div>)}
              <button className="btn line" disabled={!!busy || !changed}>{busy === "boost" ? "Checking…" : "Save extra bonuses"}</button>
              {oops("boost")}
            </form>
          </details>}

          {!app.in && (
            <div className="step" id="post">
              <h2>Post to send your application</h2>
              {!closed && <><p className="soft">{app.code ? <>Someone else scanned @{app.h} too, so your post includes <span className="code">{app.code}</span> to prove it&apos;s you. Leave it in.</> : `Keep @${app.tag} in the post. It adds ${MAX.post} points.`}</p>
              <blockquote className="preview">{text}</blockquote>
              {!app.code && <p className="soft">Your link shows your card on X. For a bigger picture, save your card and add it to the post.</p>}
              <a className="btn main" href={`https://x.com/intent/post?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer" onClick={() => { setWent(true); beacon("post_click"); publish(saved, app.code); }}>Post on X</a></>}
              <form onSubmit={(e) => { e.preventDefault(); void run("post", async () => {
                try { show((await api<{ app: View }>("confirm", { ...saved, url })).app); setTimeout(() => document.getElementById("apply")?.scrollIntoView(), 50); }
                catch (x) { const now = await api<{ app: View | null }>("status", saved).catch(() => null); if (now?.app) setApp(now.app); throw x; } // the code may be needed now
              }); }}>
                <label htmlFor="post-link">{closed ? "Posted before we closed? Paste the link" : "Then paste the link to your post"}</label>
                <div className="scan-row">
                  <input id="post-link" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://x.com/you/status/…" autoComplete="off" inputMode="url" />
                  <button className="btn line" disabled={!url.trim() || !!busy || !app.wallet}>{busy === "post" ? "Checking…" : "Send application"}</button>
                </div>
              </form>
              {!app.wallet && url.trim() && <p className="soft">Add a wallet first, so we know where your card goes.</p>}
              {oops("post")}
            </div>
          )}

          <p className="fine">{app.signed && `Verified with ${short(app.wallet)}. `}Your wallets and answers stay private. Only your X name, picture and points are public. {!closed && <button type="button" className="link" disabled={!!busy} onClick={() => void run("out", () => save())}>{busy === "out" ? "Checking…" : "Refresh my score"}</button>} {app.in
            ? <button type="button" className="link" disabled={!!busy} onClick={() => { if (confirm("Withdraw your application? Your spot, answers and saved wallets are deleted.")) void run("out", async () => { await api("apply", saved, "DELETE"); reset(); }); }}>Withdraw my application</button>
            : <button type="button" className="link" onClick={reset}>Use a different handle</button>}</p>
          {oops("out")}
        </>}
      </div>
    </section>
    <Quests app={app} saved={saved} onApp={setApp} />
  </>);
}
