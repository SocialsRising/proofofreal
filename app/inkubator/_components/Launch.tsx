"use client";
/* Quick launch: a name, a ticker and a logo, then the fee split, then one review before the wallet opens. The coin is
   made by Hookit's own contract and the creator signs it themselves. We never hold keys, funds or the coin. */
import { useEffect, useMemo, useRef, useState } from "react";
import { parseEventLogs, type Address, type Hex } from "viem";
import { useAccount } from "wagmi";
import { readContract, simulateContract, switchChain, waitForTransactionReceipt, writeContract } from "wagmi/actions";
import { api, beacon, drawEgg, eggBlob, eth, invitedBy, plainError, shrink } from "../_lib/client";
import { EXPLORER, FUNDS, HOOKIT, INK_ID, LINKS, X_TAG, ZERO, short } from "../_lib/config";
import { defaultSplit, pct, total, type Split } from "../_lib/fees";
import { FIRST_BUYS, cleanHandle, cleanLink, cleanName, cleanText, cleanTicker, factoryAbi, firstBuyWei, launchArgs, logoUrl, metadataUri } from "../_lib/launch";
import { inkWagmi } from "../_lib/wagmi";
import { OPEN, SplitList, SplitPanel } from "./Split";
import { Sheet, useOpenWallet } from "./Wallet";

const TODO = "inkb-unlisted";
export const unlisted = (): string[] => { try { const l = JSON.parse(localStorage.getItem(TODO) ?? "[]"); return Array.isArray(l) ? l.filter((x) => typeof x === "string") : []; } catch { return []; } };
const setUnlisted = (l: string[]) => { try { localStorage.setItem(TODO, JSON.stringify(l.slice(-10))); } catch {} };
/** Adds a launched coin to our list. Retries because another Ink server may be a moment behind. */
export async function record(token: string) {
  setUnlisted([...new Set([...unlisted(), token])]);
  for (let i = 0; i < 4; i++) {
    try { await api("launches", { token }); setUnlisted(unlisted().filter((t) => t !== token)); window.dispatchEvent(new Event("inkb-launched")); return true; }
    catch { await new Promise((r) => setTimeout(r, 2500)); }
  }
  return false;
}

type Stage = "review" | "upload" | "check" | "sign" | "wait" | "slow" | "done";
const SAY: Partial<Record<Stage, string>> = { upload: "Saving your logo…", check: "Testing the launch…", sign: "Confirm in your wallet", wait: "Launching on Ink…" };

export function Launch() {
  const [name, setName] = useState(""), [ticker, setTicker] = useState(""), [about, setAbout] = useState(""), [xLink, setX] = useState(""), [web, setWeb] = useState(""), [ref, setRef] = useState("");
  const [logo, setLogo] = useState<{ blob: Blob; src: string } | null>(null), [split, setSplit] = useState<Split>(() => defaultSplit(OPEN)), [buy, setBuy] = useState(0);
  const [costs, setCosts] = useState<{ fee: bigint; mcap: bigint } | null>(null), [err, setErr] = useState(""), [formErr, setFormErr] = useState("");
  const [open, setOpen] = useState(false), [stage, setStage] = useState<Stage>("review"), [tx, setTx] = useState<Hex | null>(null), [coin, setCoin] = useState<{ token: Address; symbol: string; listed: boolean } | null>(null);
  const { address, connector } = useAccount(), openWallet = useOpenWallet();
  const egg = useRef<HTMLCanvasElement>(null), file = useRef<HTMLInputElement>(null);

  const loadCosts = async () => {
    const [fee, mcap] = await Promise.all([
      readContract(inkWagmi, { address: HOOKIT.factory, abi: factoryAbi, functionName: "launchFee" }),
      readContract(inkWagmi, { address: HOOKIT.factory, abi: factoryAbi, functionName: "mcapQuoteFor", args: [ZERO] }),
    ]);
    const c = { fee, mcap }; setCosts(c); return c;
  };
  useEffect(() => { setRef(invitedBy()); loadCosts().catch(() => {}); }, []);
  useEffect(() => { if (!logo && egg.current) { const c = egg.current; drawEgg(c, ticker); document.fonts?.ready.then(() => drawEgg(c, ticker)); } }, [ticker, logo, open]);

  const links = useMemo(() => ({ x: cleanLink(xLink, "x"), web: cleanLink(web, "web") }), [xLink, web]);
  const referrer = cleanHandle(ref);
  const cost = costs ? costs.fee + firstBuyWei(costs.mcap, buy) : null;
  const working = stage !== "review" && stage !== "done" && stage !== "slow";

  async function pick(f?: File) {
    if (!f) return;
    setFormErr("");
    try { const blob = await shrink(f); if (logo) URL.revokeObjectURL(logo.src); setLogo({ blob, src: URL.createObjectURL(blob) }); } catch (e) { setFormErr((e as Error).message); }
    if (file.current) file.current.value = "";
  }
  function review(e: React.FormEvent) {
    e.preventDefault(); setFormErr("");
    if (!name.trim()) return setFormErr("Give your coin a name.");
    if (!ticker) return setFormErr("Give your coin a ticker.");
    if (xLink.trim() && !links.x) return setFormErr("That X link doesn't look right. Use a handle or an x.com link.");
    if (web.trim() && !links.web) return setFormErr("That website doesn't look right. It needs to start with https://.");
    if (ref.trim() && !referrer) return setFormErr("That referrer doesn't look like an X username. Fix it or leave it empty.");
    setErr(""); setCoin(null); setTx(null); setStage("review"); setOpen(true); beacon("launch_review");
    loadCosts().catch(() => {});
  }

  async function go() {
    if (!address || !connector) return openWallet();
    setErr("");
    let hash: Hex | null = null;
    try {
      // Ask the wallet itself: some change network without telling the page.
      if ((await connector.getChainId().catch(() => 0)) !== INK_ID) await switchChain(inkWagmi, { chainId: INK_ID, connector: connector as never });
      setStage("upload");
      const up = await fetch("/api/inkubator/logo", { method: "POST", headers: { "content-type": "application/octet-stream" }, body: logo?.blob ?? await eggBlob(ticker) });
      const got = (await up.json().catch(() => null)) as { id?: string; error?: string } | null;
      if (!up.ok || !got?.id) throw new Error(got?.error ?? "Your logo didn't upload. Try again.");
      setStage("check");
      const { fee, mcap } = await loadCosts(), firstBuy = firstBuyWei(mcap, buy), symbol = ticker;
      const uri = metadataUri({ name: name.trim(), symbol, description: cleanText(about, 280), image: logoUrl(got.id), ...(links.x && { twitter: links.x }), ...(links.web && { website: links.web }), ...(referrer && { referrer }) });
      // A dry run against the live contract: if this would fail, stop before the wallet asks for anything.
      const { request } = await simulateContract(inkWagmi, { address: HOOKIT.factory, abi: factoryAbi, functionName: "launch", args: [launchArgs({ name: name.trim(), symbol, uri, split, funds: FUNDS, firstBuy })], value: fee + firstBuy, account: address, chainId: INK_ID, connector: connector as never });
      setStage("sign"); beacon("launch_sign");
      hash = await writeContract(inkWagmi, request); setTx(hash);
      setStage("wait");
      const receipt = await waitForTransactionReceipt(inkWagmi, { hash, chainId: INK_ID, timeout: 120_000 });
      setTx(receipt.transactionHash);
      const ev = parseEventLogs({ abi: factoryAbi, eventName: "TokenLaunched", logs: receipt.logs }).find((l) => l.address.toLowerCase() === HOOKIT.factory.toLowerCase());
      if (!ev) throw new Error("That transaction was cancelled or replaced, so no coin was made.");
      setCoin({ token: ev.args.token, symbol, listed: false }); setStage("done");
      const listed = await record(ev.args.token);
      setCoin((c) => (c ? { ...c, listed } : c));
    } catch (e) {
      const m = (e as Error).name === "Error" ? (e as Error).message : plainError(e);
      // Once it's sent, never offer a second launch just because the network is slow to answer.
      if (hash && !/cancelled or replaced|revert/i.test(`${m} ${(e as Error).message}`)) setStage("slow");
      else { setErr(m); setStage("review"); }
    }
  }
  const close = () => { if (working) return; setOpen(false); if (stage === "done") { setName(""); setTicker(""); setAbout(""); setX(""); setWeb(""); setBuy(0); if (logo) URL.revokeObjectURL(logo.src); setLogo(null); } };
  const share = coin ? `https://x.com/intent/post?text=${encodeURIComponent(`I just launched $${coin.symbol} from the Inkubator by @${X_TAG}, on Ink.\n\n${LINKS.hookit}/token/${coin.token}`)}` : "";

  return (
    <section id="launch" className="launch">
      <div className="sec-head"><h2>Launch a coin</h2><p className="soft">Name it, pick a split, sign once. It&apos;s paired with ETH and trades right away, with the liquidity locked for good by Hookit.</p></div>
      <form className="launch-grid" onSubmit={review} noValidate>
        <div className="panel make">
          <div className="make-top">
            <button type="button" className="logo-pick" onClick={() => file.current?.click()} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void pick(e.dataTransfer.files[0]); }}>
              {logo ? <img src={logo.src} alt="Your logo" width={128} height={128} /> : <canvas ref={egg} width={256} height={256} aria-label="An egg logo made from your ticker" role="img" />}
              <span>{logo ? "Change logo" : "Add your logo"}</span>
            </button>
            <input ref={file} type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden onChange={(e) => void pick(e.target.files?.[0])} />
            <div className="make-fields">
              <div><label htmlFor="c-name">Name</label><input id="c-name" value={name} onChange={(e) => setName(cleanName(e.target.value))} placeholder="Scrambled" autoComplete="off" /></div>
              <div><label htmlFor="c-tick">Ticker</label><input id="c-tick" value={ticker} onChange={(e) => setTicker(cleanTicker(e.target.value))} placeholder="EGGS" autoComplete="off" autoCapitalize="characters" spellCheck={false} /></div>
            </div>
          </div>
          {logo ? <button type="button" className="link" onClick={() => { URL.revokeObjectURL(logo.src); setLogo(null); }}>Use the egg instead</button> : <p className="fine">No logo yet? You get this egg, made from your ticker.</p>}
          <fieldset className="buys">
            <legend>Buy some yourself at launch</legend>
            <div className="chips">{FIRST_BUYS.map((b) => <button key={b} type="button" aria-pressed={buy === b} onClick={() => setBuy(b)}><b>{["None", "Small", "Max"][FIRST_BUYS.indexOf(b)]}</b><span>{b ? `About ${pct(b)}${costs ? `, ${eth(firstBuyWei(costs.mcap, b))}` : ""}` : "Just launch"}</span></button>)}</div>
          </fieldset>
          <div><label htmlFor="c-ref">Who referred you? <i>Optional, public</i></label><input id="c-ref" value={ref} onChange={(e) => setRef(e.target.value)} placeholder="Their X username" autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={60} /></div>
          <details className="more">
            <summary>Add a description or links</summary>
            <div><label htmlFor="c-about">Description</label><textarea id="c-about" rows={2} maxLength={280} value={about} onChange={(e) => setAbout(e.target.value)} placeholder="What's the game?" /></div>
            <div><label htmlFor="c-x">X account</label><input id="c-x" value={xLink} onChange={(e) => setX(e.target.value)} placeholder="@yourcoin" autoComplete="off" autoCapitalize="none" spellCheck={false} /></div>
            <div><label htmlFor="c-web">Website or game link</label><input id="c-web" value={web} onChange={(e) => setWeb(e.target.value)} placeholder="https://" autoComplete="off" inputMode="url" /></div>
          </details>
        </div>
        <SplitPanel split={split} onChange={setSplit} />
        <div className="launch-bar">
          <p><b>{cost != null ? `${eth(cost)} to launch` : "0.0005 ETH to launch"}</b><span className="soft">{buy && costs ? `${eth(costs.fee)} Hookit fee plus your first buy, and a little gas` : "Hookit's launch fee, plus a little gas"}</span></p>
          <button className="btn main big">Review launch</button>
        </div>
        {formErr && <p className="err" role="alert">{formErr}</p>}
      </form>

      <Sheet open={open} onClose={close} label="Review your launch">
        {stage === "done" && coin ? <>
          <h2>${coin.symbol} is live</h2>
          <p className="soft">Your coin is at {short(coin.token)}. {coin.listed ? "It's on the Inkubator list below." : "We're adding it to the Inkubator list."} Your fees build up on Hookit, ready to claim with this wallet.</p>
          <div className="stack">
            <a className="btn main" href={`${LINKS.hookit}/token/${coin.token}`} target="_blank" rel="noopener noreferrer">See it on Hookit</a>
            <a className="btn line" href={share} target="_blank" rel="noopener noreferrer">Post it on X</a>
            {tx && <a className="btn text" href={`${EXPLORER}/tx/${tx}`} target="_blank" rel="noopener noreferrer">View the transaction</a>}
          </div>
        </> : stage === "slow" ? <>
          <h2>Sent, still waiting on Ink</h2>
          <p className="soft">Your launch was sent, but Ink hasn&apos;t confirmed it yet. Check the transaction before you try again, so you don&apos;t launch twice.</p>
          <div className="stack">{tx && <a className="btn main" href={`${EXPLORER}/tx/${tx}`} target="_blank" rel="noopener noreferrer">Check the transaction</a>}</div>
        </> : <>
          <div className="rev-top">
            {logo ? <img src={logo.src} alt="" width={64} height={64} /> : <EggThumb ticker={ticker} />}
            <div><h2>{name.trim()}</h2><p className="soft">${ticker}</p></div>
          </div>
          <SplitList split={split} />
          <ul className="facts">
            <li>You pay {cost != null ? eth(cost) : "the launch fee"}{buy && costs ? `, including your ${eth(firstBuyWei(costs.mcap, buy))} first buy` : ""}, plus gas.</li>
            <li>1 billion coins, paired with ETH, starting at about a $5,000 market value.</li>
            <li>Early buyers pay an extra fee that starts at 50% and fades to zero in 30 seconds. It slows bots down, and goes 60% to you, 10% to HKT holders and 30% to Hookit.</li>
            {split.crack + split.blue > 0 && <li>{split.crack && split.blue ? "The $CRACK and blue chip shares go in ETH to wallets" : `The ${split.crack ? "$CRACK" : "blue chip"} share goes in ETH to a wallet`} run by our team. Nothing is bought or shared out automatically yet.</li>}
            {referrer && <li>You named @{referrer} as your referrer. That&apos;s public and permanent.</li>}
            <li>The name, logo and {pct(total(split))} fee can&apos;t be changed later.</li>
          </ul>
          <button type="button" className="btn main big wide" onClick={go} disabled={working}>{SAY[stage] ?? (address ? "Launch in your wallet" : "Connect wallet")}</button>
          {err && <p className="err" role="alert">{err}</p>}
          <p className="fine">You sign this yourself, straight to Hookit&apos;s contract. Coins can lose all their value.</p>
        </>}
      </Sheet>
    </section>
  );
}
function EggThumb({ ticker }: { ticker: string }) {
  const r = useRef<HTMLCanvasElement>(null);
  useEffect(() => { if (r.current) drawEgg(r.current, ticker); }, [ticker]);
  return <canvas ref={r} width={128} height={128} aria-hidden />;
}
