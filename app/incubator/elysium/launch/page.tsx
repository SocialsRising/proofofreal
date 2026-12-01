"use client";
/* Launch on Montra with one of three templates:
   - MONTRA Paired AI: paired with $MONTRA; of every trade EARLY's 60% wallet gets 1% and the creator's wallet the rest.
   - Stock meme: paired with a 3x stock token; 100% of the creator side goes to holders, paid in that token.
   - Utility: the creator side of every fee is split 60/20/20 to EARLY's three public wallets and funds buybacks.
   Paired and stock launches then send EARLY a share of supply for a push. */
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import { erc20Abi, formatEther, isAddress, parseEther } from "viem";
import { useAccount, useBalance, usePublicClient, useReadContract, useSwitchChain, useWriteContract } from "wagmi";
import { WalletButton } from "../../../launchpad/_components/Wallet";
import { useToast } from "../../../launchpad/_components/Toast";
import Link from "next/link";
import { BUYBACKS, DEFAULT_DEV_BUY_PCT, DEFAULT_FEE_PCT, DEV_BUY_PCTS, ELYSIUM, FEE_TIERS, LINKS, MEME, PAIRED, STOCKS, MONTRA_BUILDER_CODE, PERKS, SLOTS, explorerAddr, launchpad } from "../../_lib/config";
import { Bonus, HelpLine } from "../../_components/Bits";
import { EarlyCta } from "../../_components/EarlyCta";
import { MemeFeed, MemeNextSteps, fmtPct } from "../../_components/Meme";
import { LAUNCH_ABI, MONTRA_FACTORY, SNIPE_WINDOWS, ZERO, incubatorSplit, isAddr, montra, pairedSplit, pct, safeLink, safeUrl, short, usd, type TokenDetail } from "../../_lib/montra";
import { launchedToken, prepareMontraLaunch } from "../../_lib/montraLaunch";

type Template = "paired" | "stock" | "utility";
type Step = "idle" | "switch" | "approve" | "check" | "upload" | "sign" | "confirm" | "done";
const STEPS: [Step, string][] = [["switch", "Switch to Elysium"], ["check", "Check the launch terms on-chain"], ["approve", "Approve your dev buy"], ["upload", "Upload image + details"], ["sign", "Confirm in your wallet"], ["confirm", "Wait for Elysium to confirm"]];
const DEFAULT_TPL: Template = "paired";
const TEMPLATES: { key: Template; icon: string; name: string; sub: string; tag?: string }[] = [
  { key: "paired", icon: "Ⓜ", name: "MONTRA Paired AI", sub: "Ride Elysium's #1 runner. You keep the fees.", tag: "🔥 Hot" },
  { key: "stock", icon: "📈", name: "Stock meme", sub: "Holders earn NVIDIA or Anthropic 3x" },
  { key: "utility", icon: "🛠️", name: "Practical utility", sub: "Fees fund buybacks for your community" },
];
const LINK_FIELDS = [
  ["website", "Website", "Website must be an https:// link."],
  ["twitter", "X", "X link must be an https://x.com/… link."],
  ["telegram", "Telegram", "Telegram link must be an https://t.me/… link."],
  ["discord", "Discord", "Discord link must be an https://discord.gg/… link."],
] as const;
const lp = launchpad("montra");
const SNIPES = SNIPE_WINDOWS.filter((w) => lp.snipe.includes(w.s));
const UTILITY_FIRST_BUY = "0.01";
const MONTRA_PAGE = lp.tokenUrl(PAIRED.quote);
const Check = () => <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden><path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>;
const tplFrom = (t: string | null): Template => (t === "paired" || t === "stock" || t === "utility" ? t : t === "meme" ? "stock" : DEFAULT_TPL);

function Launch() {
  const router = useRouter();
  const toast = useToast();
  const params = useSearchParams();
  const { address, chainId, isConnected } = useAccount();
  const { switchChainAsync } = useSwitchChain();
  const { writeContractAsync } = useWriteContract();
  const client = usePublicClient({ chainId: ELYSIUM.chainId });
  const bal = useBalance({ address, chainId: ELYSIUM.chainId, query: { enabled: !!address } });
  const launchFee = useReadContract({ address: MONTRA_FACTORY, abi: LAUNCH_ABI, functionName: "launchFee", chainId: ELYSIUM.chainId }).data ?? BigInt(0);

  const [tpl, setTpl] = useState<Template>(tplFrom(params.get("template")));
  const isPaired = tpl === "paired", isStock = tpl === "stock", toHolders = isStock, erc20Pair = isPaired || isStock;
  const [stockAddr, setStockAddr] = useState<`0x${string}`>(STOCKS[0].address);
  const stock = STOCKS.find((x) => x.address === stockAddr) ?? STOCKS[0];
  const [f, setF] = useState({ name: "", symbol: "", description: "", website: "", twitter: "", telegram: "", discord: "", firstBuy: tplFrom(params.get("template")) === "utility" ? UTILITY_FIRST_BUY : "" });
  const [feePct, setFeePct] = useState<number>(tplFrom(params.get("template")) === "paired" ? PAIRED.defaultFee : tplFrom(params.get("template")) === "stock" ? MEME.defaultFee : DEFAULT_FEE_PCT);
  const [payout, setPayout] = useState("");
  const [snipe, setSnipe] = useState<number>(60);
  const [img, setImg] = useState<File | null>(null);
  const [ack, setAck] = useState(false);
  const [step, setStep] = useState<Step>("idle");
  const [err, setErr] = useState("");
  const [launched, setLaunched] = useState<{ token: `0x${string}`; firstBuyOut: bigint } | null>(null);
  // Opening market cap (in the pair asset) and dollar prices per pair asset, for the dev-buy estimate and presets.
  const [pairs, setPairs] = useState<Record<string, { opening: number; usd: number | null }>>({});
  const [mt, setMt] = useState<TokenDetail | null>(null); // live $MONTRA card
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF((s) => ({ ...s, [k]: e.target.value }));
  const preview = useMemo(() => (img ? URL.createObjectURL(img) : null), [img]);
  useEffect(() => {
    montra.config().then((c) => {
      const out: Record<string, { opening: number; usd: number | null }> = {};
      const quotes = (c as { quotes?: { address: string; usd?: number | null; decimals?: number }[] }).quotes ?? [];
      for (const q of [ZERO, PAIRED.quote, ...STOCKS.map((x) => x.address)]) {
        const row = c.configs.find((x) => x.enabled !== false && x.quote.toLowerCase() === q) as { opening?: string } | undefined;
        const o = Number(row?.opening) / 1e18;
        if (o > 0) out[q] = { opening: o, usd: quotes.find((x) => x.address.toLowerCase() === q)?.usd ?? null };
      }
      setPairs(out);
    }).catch(() => {});
    montra.token(PAIRED.quote).then(setMt).catch(() => {});
  }, []);

  function pickTemplate(k: Template) {
    if (k === tpl) return;
    setTpl(k); setErr(""); setAck(false); setLaunched(null);
    setFeePct(k === "utility" ? DEFAULT_FEE_PCT : k === "paired" ? PAIRED.defaultFee : MEME.defaultFee);
    setF((s) => ({ ...s, firstBuy: k === "utility" ? UTILITY_FIRST_BUY : "" }));
    router.replace(`/incubator/elysium/launch${k === DEFAULT_TPL ? "" : `?template=${k}`}`, { scroll: false });
  }

  const fees = isPaired ? PAIRED.fees.map((t) => ({ pct: t.pct, name: t.name, desc: `You keep ${t.keep} of every trade.`, rec: "recommended" in t && !!t.recommended }))
    : isStock ? MEME.fees.map((t) => ({ pct: t.pct, name: t.name, desc: t.desc.replace("of every trade.", `of every trade, in $${stock.ticker}.`), rec: "recommended" in t && !!t.recommended }))
    : FEE_TIERS.filter((t) => lp.fees.includes(t.pct)).map((t) => ({ pct: t.pct, name: t.name, desc: t.desc, rec: "recommended" in t && !!t.recommended }));
  const keep = PAIRED.fees.find((t) => t.pct === feePct)?.keep ?? "—", keepN = parseFloat(keep) || 1;
  const firstBuy = (() => { try { return f.firstBuy.trim() ? parseEther(f.firstBuy.trim()) : BigInt(0); } catch { return BigInt(-1); } })();
  // About what share of supply a dev buy gets at the opening price, after the fee. A rough guide, not a quote.
  const pairAddr = isStock ? stock.address : isPaired ? PAIRED.quote : ZERO, opening = pairs[pairAddr]?.opening, pairUsd = pairs[pairAddr]?.usd ?? null;
  const pairSym = isStock ? stock.symbol : isPaired ? "MONTRA" : "HYPE";
  const estPct = (h: number) => (opening && h > 0 ? (100 * h * (1 - feePct / 100)) / (opening + h * (1 - feePct / 100)) : null);
  const pairBal = useReadContract({ address: pairAddr, abi: erc20Abi, functionName: "balanceOf", args: [address ?? ZERO], chainId: ELYSIUM.chainId, query: { enabled: erc20Pair && !!address } }).data;
  // Pair-token amount that buys about p% of supply at the opening price, after the fee (the inverse of estPct).
  const amtFor = (p: number) => (opening ? String(Math.ceil((p * opening) / ((100 - p) * (1 - feePct / 100)))) : "");
  // A dev buy is recommended on paired and stock launches: start at the default share, re-priced when the pair or fee changes.
  useEffect(() => { if (erc20Pair && opening) setF((s) => ({ ...s, firstBuy: amtFor(DEFAULT_DEV_BUY_PCT) })); }, [erc20Pair, pairAddr, opening, feePct]); // eslint-disable-line
  const est = firstBuy > BigInt(0) ? estPct(Number(formatEther(firstBuy))) : null;
  const payoutRaw = payout.trim() || address || "", payoutAddr = payoutRaw.toLowerCase();
  const payoutOk = isAddress(payoutRaw) && BigInt(payoutAddr) >= BigInt(0x10000) && payoutAddr !== PAIRED.treasury && payoutAddr !== MONTRA_FACTORY && payoutAddr !== PAIRED.quote;
  const fmtBal = (b: bigint) => Number(formatEther(b)).toLocaleString(undefined, { maximumFractionDigits: 2 });
  const problems = [
    !f.name.trim() && "Add a name.",
    !/^[A-Z0-9]{2,10}$/.test(f.symbol) && "Ticker: 2–10 letters or numbers.",
    !img && "Add an image (PNG, JPEG, WebP or GIF, 2 MB max).",
    img && img.size > 2 * 1024 * 1024 && "Image must be 2 MB or smaller.",
    firstBuy < BigInt(0) && `Dev buy must be a number (in ${pairSym}).`,
    erc20Pair && firstBuy > BigInt(0) && pairBal != null && pairBal < firstBuy && `You hold ${fmtBal(pairBal)} ${pairSym}: not enough for that dev buy.`,
    isPaired && !payoutOk && "Payout wallet: paste a normal wallet address you control.",
    ...LINK_FIELDS.map(([k, , msg]) => f[k].trim() && !safeLink(f[k].trim(), k) && msg),
    !ack && "Tick the box to confirm.",
  ].filter(Boolean) as string[];
  const busy = step !== "idle" && step !== "done";
  const total = firstBuy >= BigInt(0) ? (erc20Pair ? launchFee : firstBuy + launchFee) : null; // HYPE sent; an ERC-20 dev buy is pulled

  async function upload() {
    const fd = new FormData();
    fd.set("launchpad", "montra"); fd.set("image", img!); fd.set("name", f.name.trim()); fd.set("symbol", f.symbol); fd.set("description", f.description.trim());
    for (const [k] of LINK_FIELDS) fd.set(k, f[k].trim());
    const up = await fetch("/api/incubator/metadata", { method: "POST", body: fd });
    const meta = await up.json();
    if (!up.ok) throw new Error(meta.error ?? "Upload failed.");
    return meta as { imageUri: string; metadataUri: string; socials: Record<string, string> };
  }

  async function launch() {
    setErr("");
    if (!isConnected || !address || !client) return setErr("Connect your wallet first.");
    if (problems.length) return setErr(problems[0]);
    try {
      if (chainId !== ELYSIUM.chainId) { setStep("switch"); await switchChainAsync({ chainId: ELYSIUM.chainId }); }
      const call = await prepareMontraLaunch(client, address, {
        name: f.name.trim(), symbol: f.symbol, description: f.description.trim(), feePct, snipe, firstBuy,
        fees: isPaired ? (cfg) => pairedSplit(cfg, payoutAddr as `0x${string}`) : toHolders ? { feeRecipients: [MEME.holders], feeShares: [10000] } : incubatorSplit(),
        upload, onStep: setStep, quote: erc20Pair ? pairAddr : undefined,
        // An ERC-20 dev buy is pulled by the factory, so it needs an allowance for exactly this amount, asked for only
        // once the terms have checked out on-chain.
        afterCheck: erc20Pair && firstBuy > BigInt(0) ? async () => {
          const allowance = await client.readContract({ address: pairAddr, abi: erc20Abi, functionName: "allowance", args: [address, MONTRA_FACTORY] });
          if (allowance >= firstBuy) return;
          setStep("approve");
          const ah = await writeContractAsync({ address: pairAddr, abi: erc20Abi, functionName: "approve", args: [MONTRA_FACTORY, firstBuy], chainId: ELYSIUM.chainId });
          await client.waitForTransactionReceipt({ hash: ah, timeout: 180_000 });
        } : undefined,
      });
      setStep("sign");
      const hash = await writeContractAsync({ address: MONTRA_FACTORY, abi: LAUNCH_ABI, functionName: "launch", ...call, chainId: ELYSIUM.chainId });
      setStep("confirm");
      const { token, firstBuyOut } = launchedToken(await client.waitForTransactionReceipt({ hash, timeout: 180_000 }));
      setStep("done");
      toast(`$${f.symbol} is live 🚀`);
      if (erc20Pair) {
        setLaunched({ token, firstBuyOut });
        router.replace(`/incubator/elysium/launch?template=${tpl}&token=${token.toLowerCase()}`, { scroll: false });
        window.scrollTo({ top: 0, behavior: "smooth" });
      } else router.push(`/incubator/elysium/p/${token.toLowerCase()}?new=1`);
    } catch (e) {
      const m = (e as { shortMessage?: string; message?: string }).shortMessage ?? (e as Error).message ?? "Something went wrong.";
      setErr(/rejected|denied/i.test(m) ? "You cancelled in your wallet." : m.slice(0, 260));
      setStep("idle");
    }
  }

  const paramToken = params.get("token") ?? "";
  const doneToken = erc20Pair ? (launched?.token ?? (isAddr(paramToken) ? (paramToken.toLowerCase() as `0x${string}`) : null)) : null;
  const stepIdx = STEPS.findIndex(([s]) => s === step);
  const mtImg = safeUrl(mt?.imageUrl);
  const swapLink = (addr: string, label: string) => ({ href: `https://montramarkets.xyz/swap?to=${addr}`, onClick: () => { navigator.clipboard?.writeText(addr).then(() => toast(`${label} address copied: paste it under "You receive" on Montra`)).catch(() => {}); } });
  return (
    <>
      <section className="blk" style={{ paddingTop: 36 }}>
        <div className="eyebrow">Launch on {lp.name} · {lp.chain}</div>
        <h1 style={{ marginTop: 12, fontSize: "clamp(2.2rem,5vw,3.4rem)" }}>Launch your token</h1>
        <div className="tplpick" role="group" aria-label="Template">
          {TEMPLATES.map((t) => (
            <button key={t.key} type="button" aria-pressed={tpl === t.key} className={`tplopt ${tpl === t.key ? "on" : ""} ${t.key === "paired" ? "glow" : ""}`} onClick={() => pickTemplate(t.key)} disabled={busy}>
              <span className="tpl-ico" aria-hidden>{t.key === "paired" && mtImg ? <img src={mtImg} alt="" /> : t.icon}</span>{t.tag && <span className="tpl-tag">{t.tag}</span>}<b>{t.name}</b><small>{t.sub}</small>
            </button>
          ))}
        </div>
        <div style={{ marginTop: 12, maxWidth: 760 }}><Bonus lp={lp} /></div>

        {doneToken ? (
          <div style={{ marginTop: 24 }}>
            {launched && isStock && <div className="note" style={{ marginBottom: 12 }}>Every trade now pays holders in <b>{stock.symbol}</b>, streamed hourly and claimable on Montra.</div>}
            {launched && isPaired && <div className="note" style={{ marginBottom: 12 }}>Paired with <b>$MONTRA</b>. Your share of every trade streams to your payout wallet, claimable on Montra.</div>}
            {isPaired
              ? <MemeNextSteps token={doneToken} firstBuyOut={launched?.firstBuyOut} min={PAIRED.minAllocPct} choices={PAIRED.allocChoices} start={PAIRED.defaultAlloc} template="MONTRA Paired AI" />
              : <MemeNextSteps token={doneToken} firstBuyOut={launched?.firstBuyOut} />}
          </div>
        ) : (
          <>
            {isPaired && (
              <div className="pairwhy">
                <div className="pairwhy-head">
                  <span className="pair-badge" aria-hidden>{mtImg ? <img src={mtImg} alt="" /> : "M"}</span>
                  <div><div className="eyebrow">Why pair with $MONTRA</div><h2>Your token rises with Elysium&apos;s #1 runner</h2></div>
                  {mt && <a className="pair-live" href={MONTRA_PAGE} target="_blank" rel="noopener noreferrer"><span>MONTRA</span><b>{usd(mt.marketCapUsd)}</b><em className={(mt.change24hPct ?? 0) >= 0 ? "up" : "down"}>{pct(mt.change24hPct)} 24h</em></a>}
                </div>
                <div className="pairwhy-grid">
                  {PAIRED.why.map((w) => <div key={w.title}><span aria-hidden>{w.icon}</span><b>{w.title}</b><p>{w.text}</p></div>)}
                </div>
                <div className="pairwhy-foot">
                  <a className="stock-swap" {...swapLink(PAIRED.quote, "MONTRA")} target="_blank" rel="noopener noreferrer" style={{ ["--brand" as string]: "#F5C542" }}>
                    <span>Swap HYPE → <b>MONTRA</b> on Montra<small>For your dev buy. Copies the address: paste it under &quot;You receive&quot;</small></span><span aria-hidden>↗</span>
                  </a>
                  <p className="stock-fine">Paired tokens move with MONTRA both ways: if MONTRA falls, your token&apos;s dollar price falls with it. Nothing here promises returns.</p>
                </div>
              </div>
            )}
            {isStock && (
              <div className="stockpick">
                <div className="eyebrow">Your holders earn</div>
                <div className="stockpick-grid" role="group" aria-label="Stock token holders earn">
                  {STOCKS.map((x) => (
                    <button key={x.address} type="button" aria-pressed={stockAddr === x.address} className={`stockopt ${stockAddr === x.address ? "on" : ""}`} style={{ ["--brand" as string]: x.color }} onClick={() => setStockAddr(x.address)}>
                      <span className="stock-badge" aria-hidden>{x.logo ? <img src={x.logo} alt="" /> : x.mark}</span>
                      <span className="stock-txt"><b>{x.company} <em>3x</em></b><small>{x.name}</small></span>
                      <span className="stock-check" aria-hidden>✓</span>
                    </button>
                  ))}
                </div>
                <a className="stock-swap" {...swapLink(stock.address, `${stock.company} 3x`)} target="_blank" rel="noopener noreferrer" style={{ ["--brand" as string]: stock.color }}>
                  <span>Swap HYPE → <b>{stock.company} 3x</b> on Montra<small>Copies the token address: paste it under &quot;You receive&quot;</small></span><span aria-hidden>↗</span>
                </a>
                <p className="stock-fine">100% of trading fees stream to holders in {stock.symbol}. 3x tokens move about 3× the stock&apos;s daily move and can drop fast. Not backed by shares, and not affiliated with NVIDIA or Anthropic.</p>
              </div>
            )}

            <div className="grid2" style={{ marginTop: 22 }}>
              <div className="card pad" style={{ display: "grid", gap: 16 }}>
                <div style={{ display: "grid", gridTemplateColumns: "120px 1fr", gap: 16, alignItems: "start" }}>
                  <label className="upload" style={{ width: 120 }}>
                    {preview ? <img src={preview} alt="" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }} /> : <span className="muted" style={{ fontSize: ".8rem" }}>Image<br />2 MB max</span>}
                    <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={(e) => setImg(e.target.files?.[0] ?? null)} />
                  </label>
                  <div style={{ display: "grid", gap: 12 }}>
                    <div className="field"><label htmlFor="f-name">Name <span className="req">*</span></label><input id="f-name" className="inp" maxLength={32} value={f.name} onChange={set("name")} placeholder="Token name" /></div>
                    <div className="field"><label htmlFor="f-symbol">Ticker <span className="req">*</span></label><input id="f-symbol" className="inp mono" maxLength={10} value={f.symbol} onChange={(e) => setF((s) => ({ ...s, symbol: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "") }))} placeholder="TICKER" /></div>
                  </div>
                </div>
                <div className="field"><label htmlFor="f-desc">{toHolders ? "The meme" : "What is it?"}</label><textarea id="f-desc" className="inp" rows={toHolders ? 3 : 4} maxLength={1000} value={f.description} onChange={set("description")} placeholder={toHolders ? "The joke in a sentence or two." : isPaired ? "What your AI agent or project does, in a few sentences." : "What your project or agent does, in a few sentences."} /><span className="hint">Fixed forever at launch.</span></div>
                <div className="g2 grid" style={{ gap: 12 }}>
                  {LINK_FIELDS.map(([k, label]) => (
                    <div key={k} className="field"><label htmlFor={`f-${k}`}>{label}</label><input id={`f-${k}`} type="url" className="inp" value={f[k]} onChange={set(k)} placeholder={{ website: "https://", twitter: "https://x.com/…", telegram: "https://t.me/…", discord: "https://discord.gg/…" }[k]} /></div>
                  ))}
                </div>

                <div className="field"><span className="flabel">Trading fee{toHolders ? " · 100% to holders" : isPaired ? " · 1% to EARLY, the rest to you" : ""}</span>
                  <div className="feeopts" role="group" aria-label="Trading fee">
                    {fees.map((t) => (
                      <button key={t.pct} type="button" aria-pressed={feePct === t.pct} className={`feeopt ${feePct === t.pct ? "on" : ""}`} onClick={() => setFeePct(t.pct)}>
                        {t.rec && <span className="rec">Recommended</span>}
                        <span className="pc">{t.pct}%</span><span className="nm">{t.name}</span><span className="ds">{t.desc}</span>
                      </button>
                    ))}
                  </div>
                  <span className="hint">Fixed forever. {isPaired ? "Montra keeps 0.4%, EARLY's 60% wallet gets 1% for your launch push, the rest is yours. Past Montra's LP line (~$500K market cap), liquidity providers earn a share too." : `Montra keeps 0.4%; ${toHolders ? `the rest streams to holders every hour in $${stock.ticker}, you included.` : "the rest funds the buybacks."}`}</span>
                </div>
                {isPaired && <div className="field"><label htmlFor="f-payout">Your payout wallet</label>
                  <input id="f-payout" className="inp mono" value={payout} onChange={(e) => setPayout(e.target.value.trim())} placeholder={address ? `${address} (connected)` : "0x… (defaults to your connected wallet)"} spellCheck={false} />
                  <span className="hint">Gets your {keep} of every trade, forever. Leave empty to use your connected wallet.{payout && address && payoutAddr !== address.toLowerCase() ? " Double-check it: it can't be changed after launch." : ""}</span>
                  {payout && !payoutOk && <div className="warn" style={{ marginTop: 8 }}>That isn&apos;t a wallet that can receive fees.</div>}
                </div>}
                <div className="field"><span className="flabel">Anti-snipe</span>
                  <div className="chips" role="group" aria-label="Anti-snipe window">{SNIPES.map((w) => <button key={w.s} type="button" aria-pressed={snipe === w.s} className={`chip ${snipe === w.s ? "on" : ""}`} onClick={() => setSnipe(w.s)}>{w.label}</button>)}</div>
                  <span className="hint">Bots pay up to 99% during this window. Your dev buy is exempt.</span>
                </div>
                {erc20Pair ? <div className="field"><label htmlFor="f-buy">Dev buy ({pairSym}) · recommended</label>
                  <div className="chips" role="group" aria-label="Dev buy" style={{ marginBottom: 8 }}>{DEV_BUY_PCTS.map((p) => { const amt = amtFor(p); const cost = amt && pairUsd ? Number(amt) * pairUsd : null; return <button key={p} type="button" disabled={!amt} aria-pressed={!!amt && f.firstBuy === amt} className={`chip ${amt && f.firstBuy === amt ? "on" : ""}`} onClick={() => setF((s) => ({ ...s, firstBuy: amt }))}>{p}% of supply{cost != null ? ` · ~$${Math.round(cost).toLocaleString()}` : ""}</button>; })}</div>
                  <input id="f-buy" className="inp mono" value={f.firstBuy} onChange={set("firstBuy")} inputMode="decimal" placeholder={`Custom amount of ${pairSym}`} />
                  <span className="hint">Same transaction, before anyone else{isStock ? `, and you earn ${stock.ticker} on your bag too` : ""}.{est != null ? ` About ${fmtPct(est)}% of supply.` : ""}{pairBal != null ? ` You hold ${fmtBal(pairBal)} ${pairSym}.` : ""} <a {...swapLink(pairAddr, isPaired ? "MONTRA" : `${stock.company} 3x`)} target="_blank" rel="noopener noreferrer" style={{ textDecoration: "underline" }}>Swap HYPE for it ↗</a></span>
                </div> : <div className="field"><label htmlFor="f-buy">Dev buy (HYPE)</label>
                  <input id="f-buy" className="inp mono" value={f.firstBuy} onChange={set("firstBuy")} inputMode="decimal" placeholder="0" />
                  <span className="hint">Optional. Same transaction, before anyone else.</span>
                </div>}
              </div>

              <div style={{ display: "grid", gap: 14, alignContent: "start" }}>
                <div className="card pad">
                  <div className="eyebrow">Where your fees go</div>
                  {isPaired ? (
                    <>
                      <div className="bar3" style={{ marginTop: 14 }}><i className="a" style={{ width: `${(100 * keepN) / (keepN + 1)}%` }} /><i className="gold" style={{ width: `${100 / (keepN + 1)}%` }} /></div>
                      <div className="kv"><span>Your payout wallet {payoutOk && <span className="mono muted">{short(payoutAddr)}</span>}</span><b>{keep} of every trade</b></div>
                      <div className="kv"><span>EARLY 60% wallet, for your push <a className="mono muted" href={explorerAddr(PAIRED.treasury)} target="_blank" rel="noreferrer">{short(PAIRED.treasury)} ↗</a></span><b>1% of every trade</b></div>
                      <p className="muted" style={{ fontSize: ".82rem", marginTop: 10 }}>Split on-chain by Montra and fixed at launch, after Montra&apos;s 0.4%. Past Montra&apos;s LP line (~$500K market cap), liquidity providers earn a share and both scale down.</p>
                    </>
                  ) : toHolders ? (
                    <>
                      <div className="bar3" style={{ marginTop: 14 }}><i className="a" style={{ width: "100%" }} /></div>
                      <div className="kv"><span>Token holders, in {stock.symbol} every hour</span><b>100%</b></div>
                    </>
                  ) : (
                    <>
                      <div className="bar3" style={{ marginTop: 14 }}>{SLOTS.map((s, i) => <i key={s.key} className={["a", "b", "c", "b"][i]} style={{ width: `${s.bps / 100}%` }} />)}</div>
                      {SLOTS.map((s) => <div key={s.key} className="kv"><span>{s.name} <a className="mono muted" href={explorerAddr(s.wallet)} target="_blank" rel="noreferrer">{short(s.wallet)} ↗</a></span><b>{s.bps / 100}%</b></div>)}
                      <p className="muted" style={{ fontSize: ".82rem", marginTop: 10 }}>You don&apos;t take a cut. {BUYBACKS}</p>
                    </>
                  )}
                </div>

                {erc20Pair && (
                  <div className="card pad">
                    <div className="eyebrow">After launch: send EARLY {isPaired ? `${PAIRED.minAllocPct}–5` : `${MEME.minAllocPct}`}%{isPaired ? "" : "+"}, get a bigger push</div>
                    <ul className="perklist" style={{ marginTop: 10 }}>
                      {(isPaired ? PAIRED.pushTiers : MEME.pushTiers).map((t, i, a) => <li key={t.pct}><Check /><span><b>{t.pct}%{i === a.length - 1 ? "+" : ""}</b>{t.text}</span></li>)}
                    </ul>
                    <Link className="birdsbonus" href={LINKS.earlyBirds}><img src="/olympus/gods/early-birds.webp" alt="" width={40} height={40} /><span><b>Bonus: Early Birds NFT rewards</b>{MEME.birdsBonus}</span></Link>
                  </div>
                )}

                <div className="card pad" style={{ display: "grid", gap: 12 }}>
                  <div className="kv" style={{ padding: 0, borderBottom: 0 }}><span>You pay now</span><b className="mono">{total == null ? "—" : erc20Pair && firstBuy > BigInt(0) ? `${formatEther(firstBuy)} ${pairSym} + gas` : `${formatEther(total)} HYPE + gas`}</b></div>
                  {!isConnected ? <WalletButton size="lg" /> : (
                    <>
                      <div className="kv" style={{ borderBottom: 0, padding: 0 }}><span className="muted">HYPE on Elysium</span><b className="mono">{bal.data ? Number(formatEther(bal.data.value)).toFixed(4) : "—"}</b></div>
                      {bal.data && total != null && bal.data.value < total && <div className="warn">Not enough HYPE on Elysium. <a href={ELYSIUM.bridgeHelp} target="_blank" rel="noreferrer" style={{ textDecoration: "underline" }}>How to bridge ↗</a></div>}
                      <label style={{ display: "flex", gap: 10, alignItems: "flex-start", fontSize: ".86rem" }}>
                        <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} style={{ marginTop: 3 }} />
                        <span className="muted">{isPaired
                          ? <>I&apos;m launching this myself. EARLY gets 1% of every trade and my payout wallet gets {keep}, fixed at launch. My token is paired with MONTRA, so its dollar price moves with MONTRA&apos;s, up or down. Nothing here promises returns.</>
                          : isStock
                          ? <>I&apos;m launching this myself. 100% of fees go to holders in {stock.symbol}, fixed at launch. {stock.symbol} is a third-party tokenized stock with its own eligibility rules. My token isn&apos;t backed by shares. Nothing here promises returns.</>
                          : <>I&apos;m launching this myself. I get none of the trading fees and the split is fixed at launch. Rewards depend on trading. Nothing here promises returns.</>}</span>
                      </label>
                      <button className={`btn primary lg full ${isPaired ? "gold" : ""}`} onClick={launch} disabled={busy}>{busy ? "Launching…" : `Launch $${f.symbol || "TICKER"}`}</button>
                      {busy && <div className="stepper">{STEPS.filter(([s]) => s !== "approve" || (erc20Pair && firstBuy > BigInt(0))).map(([s, l], n) => { const i = STEPS.findIndex(([x]) => x === s); return <div key={s} className={i < stepIdx ? "done" : i === stepIdx ? "on" : ""}><i>{i < stepIdx ? "✓" : n + 1}</i>{l}</div>; })}</div>}
                      {err && <div className="warn">{err}</div>}
                      {!err && !busy && problems.length > 0 && <p className="muted" style={{ fontSize: ".82rem" }}>{problems[0]}</p>}
                    </>
                  )}
                  <p className="muted" style={{ fontSize: ".78rem" }}>Sent to Montra&apos;s factory <a className="mono" href={explorerAddr(MONTRA_FACTORY)} target="_blank" rel="noreferrer">{short(MONTRA_FACTORY)} ↗</a>{MONTRA_BUILDER_CODE ? <> · builder code <span className="mono">{MONTRA_BUILDER_CODE}</span></> : null}.</p>
                  <HelpLine />
                </div>

                {tpl === "utility" && (
                  <div className="card pad">
                    <div className="eyebrow">You get</div>
                    <ul className="perklist">
                      {[...PERKS, { title: "A launch kit and a directory spot", text: "Ready-to-post launch posts plus a listing in the EARLY directory." }].map((p) => (
                        <li key={p.title}><Check /><span><b>{p.title}</b>{p.text}</span></li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </section>
      {isStock && <MemeFeed />}

      <section className="blk">
        <div className="sh"><div className="eyebrow">Not sure what to launch?</div><h2>Ask the people who&apos;ll buy it</h2></div>
        <div className="askgrid">
          <a className="askcard" href={LINKS.telegram} target="_blank" rel="noopener noreferrer">
            <span className="ask-ico" aria-hidden>💬</span>
            <div><b>Join the EARLY AI Telegram, free</b><p>Talk through your idea with other builders and traders, and hear what they actually want to see launched.</p></div>
            <span className="btn sm">Open Telegram ↗</span>
          </a>
          <a className="askcard whale" href={LINKS.discord} target="_blank" rel="noopener noreferrer">
            <span className="ask-ico" aria-hidden>🐋</span>
            <div><b>Ask our top whales</b><p>Hold <b>1M / 5M / 10M / 20M / 30M $EARLY</b> to unlock higher tiers in our Discord and hear what the biggest buyers want most.</p></div>
            <span className="btn sm primary">Join the Discord ↗</span>
          </a>
        </div>
      </section>
      <EarlyCta />
    </>
  );
}

export default function LaunchPage() {
  return <Suspense fallback={<section className="blk"><div className="empty">Loading…</div></section>}><Launch /></Suspense>;
}
