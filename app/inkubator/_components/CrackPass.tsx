"use client";
/* Crack Pass application: scan a handle, sign with a wallet, post, paste the link. The result stays in this browser. */
import { useEffect, useState } from "react";
import { useAccount } from "wagmi";
import { signMessage } from "wagmi/actions";
import type { View } from "../_lib/apply";
import { api, beacon, compact, invitedBy, plainError, usd } from "../_lib/client";
import { PATH, SITE, X_TAG, short } from "../_lib/config";
import { walletMessage } from "../_lib/message";
import { BOOSTS, BOOST_EACH, MAX, MAX_BOOST, type BoostKey, type BoostState } from "../_lib/score";
import { inkWagmi } from "../_lib/wagmi";
import { Egg } from "./Egg";
import { useOpenWallet } from "./Wallet";

const SAVED = "inkb-pass";
type Saved = { key: string; x: string };
const read = (): Saved | null => { try { const s = JSON.parse(localStorage.getItem(SAVED) ?? "null"); return s?.key && s?.x ? s : null; } catch { return null; } };
const write = (s: Saved | null) => { try { if (s) localStorage.setItem(SAVED, JSON.stringify(s)); else localStorage.removeItem(SAVED); } catch {} };

const pts = (n: number) => String(Math.round(n * 10) / 10);
const years = (t: number) => { const y = (Date.now() - t) / 31_557_600_000; return y >= 1 ? `${Math.floor(y)} ${Math.floor(y) === 1 ? "year" : "years"} old` : "Under a year old"; };
const BOOST_TEXT: Record<BoostState, string> = { ok: `Added, ${BOOST_EACH} points`, empty: "No activity on this wallet yet", used: "Already used on an application", unchecked: "Couldn't check it. Save again in a minute" };

function Part({ name, got, max, children }: { name: string; got: number; max: number; children: React.ReactNode }) {
  return (
    <li className="part">
      <div className="part-top"><b>{name}</b><span className="num">{pts(got)} <i>of {max}</i></span></div>
      <div className="meter" aria-hidden><span style={{ width: `${Math.min(100, (got / max) * 100)}%` }} /></div>
      <div className="part-note">{children}</div>
    </li>
  );
}

export function CrackPass() {
  const [app, setApp] = useState<View | null>(null), [saved, setSaved] = useState<Saved | null>(null);
  const [handle, setHandle] = useState(""), [url, setUrl] = useState(""), [paste, setPaste] = useState<string | null>(null);
  const [boost, setBoost] = useState<Partial<Record<BoostKey, string>>>({}), [idea, setIdea] = useState(""), [ref, setRef] = useState(""), [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(""), [err, setErr] = useState<{ at: string; m: string } | null>(null);
  const { address, connector } = useAccount(), openWallet = useOpenWallet();

  const show = (a: View) => { setApp(a); setIdea(a.idea); setRef(a.ref); setBoost(Object.fromEntries(BOOSTS.map((b) => [b.key, a.boosts[b.key]?.w ?? ""]))); };
  useEffect(() => {
    beacon("view"); setRef(invitedBy());
    const s = read();
    if (!s) return;
    setBusy("load");
    api<{ app: View | null }>("status", s).then((r) => { if (r.app) { setSaved(s); show(r.app); } else { setHandle(s.x); write(null); } }).catch(() => { setSaved(s); setHandle(s.x); }).finally(() => setBusy(""));
  }, []);

  async function run(at: string, f: () => Promise<void>) {
    setBusy(at); setErr(null);
    try { await f(); } catch (e) { setErr({ at, m: (e as Error).name === "Error" ? (e as Error).message : plainError(e) }); }
    setBusy("");
  }
  async function save(extra: { x?: string; wallet?: string; sig?: string; issued?: string } = {}) {
    const x = extra.x ?? app?.h ?? handle;
    const r = await api<{ key: string; app: View }>("apply", { key: saved?.key, x, wallet: extra.wallet ?? app?.wallet ?? "", sig: extra.sig, issued: extra.issued, boosts: boost, idea, ref });
    const s = { key: r.key, x: r.app.h };
    write(s); setSaved(s); show(r.app);
  }
  const sign = () => run("wallet", async () => {
    if (!app || !address || !connector) return;
    const issued = new Date().toISOString();
    const sig = await signMessage(inkWagmi, { account: address, connector: connector as never, message: walletMessage(app.h, address, issued) });
    await save({ wallet: address, sig, issued }); setPaste(null);
  });
  const reset = () => { write(null); setSaved(null); setApp(null); setHandle(""); setUrl(""); setBoost({}); setIdea(""); setRef(invitedBy()); setErr(null); };
  const invite = app ? `${SITE}${PATH}?ref=${app.h}` : "";
  const oops = (at: string) => err?.at === at && <p className="err" role="alert">{err.m}</p>;

  const text = app ? `My egg scored ${app.total} on the Inkubator.\n\nI'm applying for the free Crack Pass by @${X_TAG} on Ink.\n\n${app.code}\n${invite}` : "";
  const held = app?.hold.filter((h) => h.has || h.nfts) ?? [];
  const boosted = app ? BOOSTS.filter((b) => (boost[b.key] ?? "").trim() !== (app.boosts[b.key]?.w ?? "")).length > 0 || idea.trim() !== app.idea || ref.trim().replace(/^@/, "") !== app.ref : false;

  return (
    <section className={`pass ${app ? "scanned" : ""}`} id="crack-pass">
      <div className="pass-egg"><Egg score={app ? app.total : null} busy={busy === "scan" || busy === "load"} who={app?.h} /></div>
      <div className="pass-main">
        {!app ? <>
          <h1>The experimental onchain hub of Ink</h1>
          <p className="lead">The Crack Pass is our free mint, and applications are open now. You can also <a href="#launch">launch a coin</a>.</p>
          <form className="scan" onSubmit={(e) => { e.preventDefault(); void run("scan", () => save({ x: handle, wallet: "" })); }}>
            <div className="pair">
              <div><label htmlFor="x-handle">Your X handle</label><input id="x-handle" value={handle} onChange={(e) => setHandle(e.target.value)} placeholder="@inkonchain" autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={60} /></div>
              <div><label htmlFor="x-ref">Who referred you? <i>Optional</i></label><input id="x-ref" value={ref} onChange={(e) => setRef(e.target.value)} placeholder="Their X username" autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={60} /></div>
            </div>
            <button className="btn main big" disabled={!!busy}>{busy === "scan" ? "Scanning…" : "Scan my egg"}</button>
            {oops("scan")}
            <p className="fine">No login needed. The mint date and supply aren&apos;t set yet, and applying doesn&apos;t guarantee a pass.</p>
          </form>
        </> : <>
          <div className="who">
            {app.avatar ? <img src={app.avatar} alt="" width={56} height={56} referrerPolicy="no-referrer" /> : <span className="who-blank" aria-hidden />}
            <div>
              <h1 className="who-name">{app.in ? "Your spot is locked" : `@${app.h}, you scored ${app.total}`}</h1>
              <p className="soft">{app.in ? <>@{app.h} is number {app.rank ?? "?"} of {app.of ?? "?"} by score. Add more below any time.</> : app.signed ? "Now post to lock your spot." : "Add your wallet, then post to lock your spot."}</p>
            </div>
          </div>

          <ul className="parts">
            <Part name="X account" got={app.parts.x} max={MAX.x}>{[app.x.created && years(app.x.created), app.x.followers != null && `${compact(app.x.followers)} followers`, app.x.posts != null && `${compact(app.x.posts)} posts`].filter(Boolean).join(", ")}{app.x.followers == null && `${app.x.created ? ". " : ""}${app.in ? "We couldn't read your follower count" : app.x.created ? "Your followers get counted when you post" : "We can't read this profile yet. Check the spelling. If it's right, your post fills this in"}`}</Part>
            <Part name="Ethos" got={app.parts.ethos} max={MAX.ethos}>{app.ethos == null ? <>No Ethos profile found. <a href="https://app.ethos.network" target="_blank" rel="noopener noreferrer">Make one on Ethos</a></> : `Credibility score ${app.ethos.toLocaleString("en-US")}`}</Part>
            <Part name="Ink activity" got={app.parts.ink} max={MAX.ink}>{app.signed && app.ink ? `${compact(app.ink.txs)} transactions${app.ink.since ? `, active for over ${app.ink.since === 365 ? "a year" : `${app.ink.since} days`}` : ""}` : "Counts once you sign with your wallet"}</Part>
            <Part name="Ink holdings" got={app.parts.hold} max={MAX.hold}>{app.signed ? (held.length ? held.map((h) => `${h.name}${h.nfts ? ` ${h.nfts} NFT${h.nfts > 1 ? "s" : ""}` : h.usd != null ? ` ${usd(h.usd)}` : ""}`).join(", ") : "None of the six we look for") : "HKT, SENTRY, QUOTRON, WIRED, Thinkers, Templars of the Storm"}</Part>
          </ul>

          {(!app.signed || (address && address.toLowerCase() !== app.wallet)) && <div className="step">
            <h2>{app.signed ? "Use a different wallet?" : "Add your Ink wallet"}</h2>
            {app.signed && <p className="soft">You signed with {short(app.wallet)}, but {short(address!)} is connected now.</p>}
            {!app.signed && <p className="soft">{app.wallet ? `${short(app.wallet)} is saved for the mint. ` : ""}{app.waiting ? `Sign with it to add ${app.waiting} ${app.waiting === 1 ? "point" : "points"}.` : "Signing is free, sends no transaction and proves the wallet is yours."}</p>}
            <div className="step-row">
              {address ? <button type="button" className="btn main" onClick={sign} disabled={!!busy}>{busy === "wallet" ? "Check your wallet…" : `Sign with ${short(address)}`}</button> : <button type="button" className="btn main" onClick={openWallet}>Connect wallet</button>}
              {!app.wallet && paste === null && <button type="button" className="btn text" onClick={() => setPaste("")}>Paste an address instead</button>}
            </div>
            {paste !== null && !app.wallet && (
              <form className="scan-row" onSubmit={(e) => { e.preventDefault(); void run("wallet", async () => { await save({ wallet: paste.trim() }); setPaste(null); }); }}>
                <input value={paste} onChange={(e) => setPaste(e.target.value)} placeholder="0x…" aria-label="Your Ink wallet address" autoComplete="off" autoCapitalize="none" spellCheck={false} />
                <button className="btn line" disabled={!paste.trim() || !!busy}>Save address</button>
              </form>
            )}
            {oops("wallet")}
          </div>}

          {!app.in && (
            <div className="step">
              <h2>Post to lock your spot</h2>
              <p className="soft">Keep @{app.tag} and your code <span className="code">{app.code}</span> in the post. It adds {MAX.post} points.</p>
              <a className="btn main" href={`https://x.com/intent/post?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer" onClick={() => beacon("post_click")}>Post on X</a>
              <form onSubmit={(e) => { e.preventDefault(); void run("post", async () => { const r = await api<{ app: View }>("confirm", { ...saved, url }); show(r.app); }); }}>
                <label htmlFor="post-link">Then paste the link to your post</label>
                <div className="scan-row">
                  <input id="post-link" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://x.com/you/status/…" autoComplete="off" inputMode="url" />
                  <button className="btn line" disabled={!url.trim() || !!busy || !app.wallet}>{busy === "post" ? "Checking…" : "Lock my spot"}</button>
                </div>
              </form>
              {!app.wallet && url.trim() && <p className="soft">Add a wallet first, so we know where your pass goes.</p>}
              {oops("post")}
            </div>
          )}

          {app.in && (
            <div className="step">
              <h2>Invite friends</h2>
              <p className="soft">{app.invited ? `${app.invited} ${app.invited === 1 ? "person" : "people"} locked a spot and named you.` : "Your link fills in your name as their referrer."} It doesn&apos;t change your score.</p>
              <button type="button" className="btn line" onClick={() => { navigator.clipboard.writeText(invite).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); }, () => window.prompt("Copy your link", invite)); }}>{copied ? "Copied" : "Copy my invite link"}</button>
            </div>
          )}

          <details className="step">
            <summary><h2>Boost your score</h2><span className="num">{app.parts.boost} <i>of {MAX_BOOST}</i></span></summary>
            <form className="boosts" onSubmit={(e) => { e.preventDefault(); void run("boost", () => save()); }}>
              <p className="soft">Add wallets you already use. Each one with activity adds {BOOST_EACH} points and can only be used once.</p>
              {BOOSTS.map((b) => { const s = app.boosts[b.key]; const same = s && s.w === (boost[b.key] ?? "").trim(); return (
                <div key={b.key}>
                  <label htmlFor={`b-${b.key}`}>{b.name} wallet</label>
                  <input id={`b-${b.key}`} value={boost[b.key] ?? ""} onChange={(e) => setBoost({ ...boost, [b.key]: e.target.value })} placeholder={b.chain === "evm" ? "0x…" : b.chain === "solana" ? "Solana address" : "0x… or Solana address"} autoComplete="off" autoCapitalize="none" spellCheck={false} />
                  {same && <span className={`fine ${s.s === "ok" ? "good" : ""}`}>{BOOST_TEXT[s.s]}</span>}
                </div>); })}
              <div>
                <label htmlFor="b-idea">What would you build or launch on Ink? <i>Optional, no points</i></label>
                <textarea id="b-idea" rows={2} maxLength={280} value={idea} onChange={(e) => setIdea(e.target.value)} />
              </div>
              <div>
                <label htmlFor="b-ref">Who referred you? <i>Optional, no points</i></label>
                <input id="b-ref" value={ref} onChange={(e) => setRef(e.target.value)} placeholder="Their X username" autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={60} />
              </div>
              <button className="btn line" disabled={!!busy || !boosted}>{busy === "boost" ? "Checking…" : "Save"}</button>
              {oops("boost")}
            </form>
          </details>

          <p className="fine">{app.signed && `Signed with ${short(app.wallet)}. `}Your wallets stay private and are only used to score your application and run the mint. <button type="button" className="link" disabled={!!busy} onClick={() => void run("out", () => save())}>{busy === "out" ? "Checking…" : "Refresh my score"}</button> {app.in
            ? <button type="button" className="link" disabled={!!busy} onClick={() => { if (confirm("Withdraw your application? Your spot and saved wallets are deleted.")) void run("out", async () => { await api("apply", saved, "DELETE"); reset(); }); }}>Withdraw my application</button>
            : <button type="button" className="link" onClick={reset}>Use a different handle</button>}</p>
          {oops("out")}
        </>}
      </div>
    </section>
  );
}
