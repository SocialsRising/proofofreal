"use client";
/* Social Engine: see who holds an Elysium token (with pump.fun and Fomo wallets tagged from chain), then reach them with a
   free batch sender. Holder data: Montra's public API. Wallet tags: each wallet's EIP-7702 delegate, read from chain.
   Sends: through EARLY Batch Send (contracts/EarlyBatchSend.sol: no owner, no fees, holds nothing; 200 wallets per
   transaction) once it's deployed, otherwise straight from the user's wallet. Never any fee. */
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { concatHex, encodeFunctionData, erc20Abi, formatUnits, isAddress, keccak256, type PublicClient } from "viem";
import { useAccount, useConfig, usePublicClient } from "wagmi";
import { getCapabilities, sendCalls, sendTransaction, switchChain, waitForCallsStatus, waitForTransactionReceipt, writeContract } from "wagmi/actions";
import { WalletButton } from "../../launchpad/_components/Wallet";
import { useToast } from "../../launchpad/_components/Toast";
import { CREATE2_DEPLOYER, CREATE2_DEPLOYER_CODE_HASH } from "../_lib/anvilArtifacts";
import { BATCH_ABI, BATCH_INITCODE, BATCH_RUNTIME_HASH, BATCH_SALT, BATCH_SEND } from "../_lib/batchArtifacts";
import { ELYSIUM, explorerAddr, explorerTx } from "../_lib/config";
import { montra, short, type TokenDetail } from "../_lib/montra";
import { KIND_LABEL, MAX_ROWS, loadHolders, loadKinds, parseList, type HolderList, type Kind, type SendRow } from "./engine";

const EARLY = "0x2a67aee95a8e28307d720685cf3e8b0ab10284a5";
const CHAIN = ELYSIUM.chainId;
const BUNDLE = 10; // transfers per wallet confirmation when the wallet can bundle calls (EIP-5792)
const PER_TX = 200; // wallets per EARLY Batch Send transaction (~5.2M gas for 200 token transfers)

const compact = (v: bigint, d: number) => new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 2 }).format(Number(formatUnits(v, d)));
const full = (v: bigint, d: number) => Number(formatUnits(v, d)).toLocaleString(undefined, { maximumFractionDigits: 6 });
const money = (n: number) => (n >= 1 ? `$${n.toLocaleString(undefined, { maximumFractionDigits: 0 })}` : n > 0 ? `$${n.toFixed(2)}` : "—");
const pctTxt = (p: number) => (p >= 0.01 ? `${p.toFixed(2)}%` : p > 0 ? "<0.01%" : "0%");
const errMsg = (e: unknown) => {
  const m = (e as { shortMessage?: string; message?: string }).shortMessage ?? (e as Error)?.message ?? "Something went wrong.";
  return /rejected|denied|cancel/i.test(m) ? "You cancelled in your wallet." : m.slice(0, 200);
};
const cancelled = (e: unknown) => /rejected|denied|cancel/i.test(String((e as { shortMessage?: string })?.shortMessage ?? (e as Error)?.message ?? ""));
const opensea = (a: string) => `https://opensea.io/${a}`;

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv" }));
  const a = document.createElement("a"); a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* ---------- Holders ---------- */

type Filter = "all" | Kind;
const FILTERS: Filter[] = ["all", "pump", "fomo", "wallet", "smart", "contract"];

function Holders({ onSend }: { onSend: (addrs: string[], from: string) => void }) {
  const router = useRouter();
  const params = useSearchParams();
  const client = usePublicClient({ chainId: CHAIN }) as PublicClient | undefined;
  const toast = useToast();
  const [input, setInput] = useState(params.get("t") ?? "");
  const [token, setToken] = useState<`0x${string}` | null>(null);
  const [meta, setMeta] = useState<TokenDetail | null>(null);
  const [decimals, setDecimals] = useState(18);
  const [list, setList] = useState<HolderList | null>(null);
  const [kinds, setKinds] = useState<Record<string, Kind>>({});
  const [scanned, setScanned] = useState(0);
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const run = useRef(0);

  const load = useCallback(async (t: `0x${string}`) => {
    if (!client) return;
    const my = ++run.current;
    setToken(t); setErr(""); setList(null); setMeta(null); setKinds({}); setScanned(0); setFilter("all"); setQ(""); setLoading(true);
    try {
      const [m, h, dec] = await Promise.all([
        montra.token(t).catch(() => null),
        loadHolders(t),
        client.readContract({ address: t, abi: erc20Abi, functionName: "decimals" }).catch(() => 18),
      ]);
      if (my !== run.current) return;
      setMeta(m); setList(h); setDecimals(Number(dec)); setLoading(false);
      const ks = await loadKinds(client, h.holders.map((x) => x.address), (n) => my === run.current && setScanned(n));
      if (my === run.current) setKinds(ks);
    } catch (e) {
      if (my !== run.current) return;
      setLoading(false);
      setErr((e as Error).message === "unknown token" ? "Montra doesn't list this token. Holder lists cover tokens traded on Montra (Elysium) for now." : "Couldn't load holders. Try again in a minute.");
    }
  }, [client]);

  // Open a shared link (?t=0x…) straight away.
  useEffect(() => {
    const t = (params.get("t") ?? "").trim();
    if (client && isAddress(t, { strict: false }) && t.toLowerCase() !== token) { setInput(t); load(t.toLowerCase() as `0x${string}`); }
  }, [client]); // eslint-disable-line react-hooks/exhaustive-deps

  function submit(e?: React.FormEvent, value = input) {
    e?.preventDefault();
    const t = value.trim();
    if (!isAddress(t, { strict: false })) return setErr("Paste a token contract address (0x… 40 characters).");
    const a = t.toLowerCase() as `0x${string}`;
    router.replace(`?t=${a}#holders`, { scroll: false });
    load(a);
  }

  const done = !!list && scanned >= list.holders.length;
  const rows = useMemo(() => {
    if (!list) return [];
    const s = q.trim().toLowerCase();
    return list.holders.map((h, i) => ({ ...h, rank: i + 1, kind: kinds[h.address] as Kind | undefined }))
      .filter((h) => (filter === "all" || h.kind === filter) && (!s || h.address.includes(s)));
  }, [list, kinds, filter, q]);
  const counts = useMemo(() => {
    const c: Record<string, { n: number; pct: number }> = {};
    for (const h of list?.holders ?? []) { const k = kinds[h.address]; if (!k) continue; (c[k] ??= { n: 0, pct: 0 }); c[k].n++; c[k].pct += h.pct; }
    return c;
  }, [list, kinds]);
  const maxPct = Math.max(0.0001, ...(list?.holders.map((h) => h.pct) ?? [0]));
  const price = meta?.priceUsd ?? null;
  const sym = meta?.symbol ? `$${meta.symbol}` : "tokens";

  const copy = (a: string) => navigator.clipboard?.writeText(a).then(() => toast("Address copied"), () => toast("Couldn't copy"));
  const people = rows.filter((r) => r.kind && r.kind !== "contract").map((r) => r.address);

  return (
    <div className="se-panel">
      <form className="se-search" onSubmit={submit}>
        <input className="inp mono" value={input} onChange={(e) => setInput(e.target.value)} placeholder="Paste an Elysium token address (0x…)" aria-label="Token contract address" spellCheck={false} autoComplete="off" />
        <button className="btn primary" type="submit" disabled={loading}>{loading ? "Loading…" : "Show holders"}</button>
      </form>
      {!token && <p className="muted se-hint">Try it with <button type="button" className="se-link" onClick={() => { setInput(EARLY); submit(undefined, EARLY); }}>$EARLY</button>. Shows up to 200 holders of any Montra token, with full addresses you can copy in one click.</p>}
      {err && <div className="warn">{err}</div>}

      {token && (meta || list) && (
        <div className="se-tok">
          {meta?.imageUrl ? <img src={meta.imageUrl} alt="" width={44} height={44} /> : <span className="se-tok-ph" aria-hidden>🪙</span>}
          <div>
            <b>{meta?.name ?? short(token)}</b> {meta?.symbol && <span className="muted">${meta.symbol}</span>}
            <div className="se-tok-links">
              <a href={`https://montramarkets.xyz/token/${token}`} target="_blank" rel="noopener noreferrer">Montra ↗</a>
              <a href={`https://opensea.io/token/elysium/${token}?holdersAll=true`} target="_blank" rel="noopener noreferrer">OpenSea holders ↗</a>
              <a href={explorerAddr(token)} target="_blank" rel="noopener noreferrer">Explorer ↗</a>
            </div>
          </div>
          {meta?.marketCapUsd != null && <div className="se-tok-mc"><small>Market cap</small><b>{money(meta.marketCapUsd)}</b></div>}
        </div>
      )}

      {list && (
        <>
          <div className="se-stats">
            <div><b>{list.count.toLocaleString()}</b><span>Holders{list.count > list.holders.length ? ` · top ${list.holders.length} below` : ""}</span></div>
            <div><b>{pctTxt(list.top10Pct)}</b><span>Top 10 hold</span></div>
            <div className="k-pump"><b>{done ? counts.pump?.n ?? 0 : "…"}</b><span>On pump.fun{done && counts.pump ? ` · ${pctTxt(counts.pump.pct)}` : ""}</span></div>
            <div className="k-fomo"><b>{done ? counts.fomo?.n ?? 0 : "…"}</b><span>On Fomo{done && counts.fomo ? ` · ${pctTxt(counts.fomo.pct)}` : ""}</span></div>
          </div>
          {!done && <div className="se-scan" role="status"><i style={{ width: `${(scanned / Math.max(1, list.holders.length)) * 100}%` }} />Reading wallet types from chain… {scanned}/{list.holders.length}</div>}

          <div className="se-tools">
            <div className="se-filters" role="tablist" aria-label="Filter holders">
              {FILTERS.map((f) => {
                const n = f === "all" ? list.holders.length : counts[f]?.n ?? 0;
                if (f !== "all" && done && !n) return null;
                return <button key={f} type="button" role="tab" aria-selected={filter === f} className={`chip ${filter === f ? "on" : ""} ${f !== "all" ? `k-${f}` : ""}`} onClick={() => setFilter(f)}>{f === "all" ? "All" : KIND_LABEL[f]} <span>{done || f === "all" ? n : "…"}</span></button>;
              })}
            </div>
            <input className="inp se-q mono" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a wallet 0x…" aria-label="Find a wallet" spellCheck={false} />
          </div>

          <div className="se-tablewrap">
            <table className="se-table">
              <thead><tr><th>#</th><th>Wallet</th><th className="r">Balance</th><th className="r">% held</th><th className="r hide-s">Value</th><th className="r hide-s">Links</th></tr></thead>
              <tbody>
                {rows.map((h) => (
                  <tr key={h.address} className={h.kind ? `k-${h.kind}` : ""}>
                    <td className="se-rank">{h.rank}</td>
                    <td>
                      <div className="se-who">
                        <button type="button" className="se-addr mono" onClick={() => copy(h.address)} title="Copy address"><span className="se-full">{h.address}</span><span className="se-short">{short(h.address)}</span><i aria-hidden>⧉</i></button>
                        {h.kind && h.kind !== "wallet" && <span className={`se-badge k-${h.kind}`}>{KIND_LABEL[h.kind]}</span>}
                        {h.isCreator && <span className="se-badge creator">Creator</span>}
                      </div>
                    </td>
                    <td className="r mono" title={`${full(h.balance, decimals)} ${sym}`}>{compact(h.balance, decimals)}</td>
                    <td className="r"><div className="se-pct"><span>{pctTxt(h.pct)}</span><i style={{ width: `${Math.max(2, (h.pct / maxPct) * 100)}%` }} /></div></td>
                    <td className="r hide-s">{price != null ? money(Number(formatUnits(h.balance, decimals)) * price) : "—"}</td>
                    <td className="r hide-s se-links"><a href={opensea(h.address)} target="_blank" rel="noopener noreferrer">Profile ↗</a><a href={explorerAddr(h.address)} target="_blank" rel="noopener noreferrer">Explorer ↗</a></td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!rows.length && <div className="empty" style={{ margin: 12 }}>No holders match.</div>}
          </div>

          <div className="se-actions">
            <button type="button" className="btn primary" disabled={!done || !people.length} onClick={() => onSend(people, filter === "all" ? `top ${sym} holders` : `${KIND_LABEL[filter as Kind]} holders of ${sym}`)}>Send to these {people.length || ""} wallets →</button>
            <button type="button" className="btn" disabled={!rows.length} onClick={() => navigator.clipboard?.writeText(rows.map((r) => r.address).join("\n")).then(() => toast(`${rows.length} addresses copied`))}>Copy addresses</button>
            <button type="button" className="btn" disabled={!rows.length} onClick={() => download(`${meta?.symbol ?? "token"}-holders.csv`, ["address,balance,pct,type", ...rows.map((r) => `${r.address},${formatUnits(r.balance, decimals)},${r.pct},${r.kind ? KIND_LABEL[r.kind] : ""}`)].join("\n"))}>Download CSV</button>
          </div>
          <p className="muted se-note">pump.fun and Fomo tags come from each wallet&apos;s on-chain smart-wallet type, the same wallets OpenSea shows as pump.fun and Fomo profiles. A tag means the wallet was made in that app; it&apos;s a strong signal, not a guarantee. Contracts (like pools) are left out of “Send to these”.</p>
        </>
      )}
    </div>
  );
}

/* ---------- Batch sender ---------- */

type St = { s: "queued" | "sending" | "sent" | "ok" | "fail"; hash?: string; err?: string };
type Asset = { kind: "native" } | { kind: "token"; address: `0x${string}` };

function Sender({ preset }: { preset: { text: string; from: string; key: number } | null }) {
  const config = useConfig();
  const client = usePublicClient({ chainId: CHAIN }) as PublicClient | undefined;
  const { address: me, isConnected, chainId } = useAccount();
  const toast = useToast();
  const [native, setNative] = useState(false);
  const [tokenIn, setTokenIn] = useState("");
  const [info, setInfo] = useState<{ symbol: string; decimals: number; balance: bigint | null } | null>(null);
  const [infoErr, setInfoErr] = useState("");
  const [text, setText] = useState("");
  const [each, setEach] = useState("");
  const [from, setFrom] = useState("");
  const [status, setStatus] = useState<Record<number, St>>({});
  const [running, setRunning] = useState(false);
  const [err, setErr] = useState("");
  const [bundle, setBundle] = useState<boolean | null>(null);
  const [useBundle, setUseBundle] = useState(true);
  const stop = useRef(false);
  const fileRef = useRef<HTMLInputElement>(null);
  // EARLY Batch Send: "ready" only when the on-chain code matches contracts/EarlyBatchSend.sol exactly.
  const [batch, setBatch] = useState<"ready" | "missing" | "unknown">("unknown");
  const [deploying, setDeploying] = useState(false);
  const checkBatch = useCallback(async () => {
    if (!client) return;
    // viem returns undefined for an address with no code; null here means the read itself failed.
    const code = await client.getCode({ address: BATCH_SEND }).then((c) => c ?? "0x", () => null);
    setBatch(code == null ? "unknown" : code === "0x" ? "missing" : keccak256(code) === BATCH_RUNTIME_HASH ? "ready" : "unknown");
  }, [client]);
  useEffect(() => { checkBatch(); }, [checkBatch]);

  useEffect(() => { if (preset) { setText(preset.text); setFrom(preset.from); setStatus({}); setErr(""); } }, [preset]);

  const asset: Asset | null = native ? { kind: "native" } : isAddress(tokenIn.trim(), { strict: false }) ? { kind: "token", address: tokenIn.trim().toLowerCase() as `0x${string}` } : null;
  const assetKey = asset ? (asset.kind === "native" ? "native" : asset.address) : "";

  // Token details + the sender's balance.
  const refresh = useCallback(async () => {
    if (!client || !asset) { setInfo(null); return; }
    setInfoErr("");
    try {
      if (asset.kind === "native") {
        setInfo({ symbol: ELYSIUM.gas, decimals: 18, balance: me ? await client.getBalance({ address: me }) : null });
        return;
      }
      const code = await client.getCode({ address: asset.address });
      if (!code || code === "0x") { setInfo(null); setInfoErr("No contract at that address on Elysium."); return; }
      const [symbol, decimals, balance] = await Promise.all([
        client.readContract({ address: asset.address, abi: erc20Abi, functionName: "symbol" }).catch(() => "tokens"),
        client.readContract({ address: asset.address, abi: erc20Abi, functionName: "decimals" }),
        me ? client.readContract({ address: asset.address, abi: erc20Abi, functionName: "balanceOf", args: [me] }) : Promise.resolve(null),
      ]);
      setInfo({ symbol: String(symbol).slice(0, 16), decimals: Number(decimals), balance });
    } catch { setInfo(null); setInfoErr("That doesn't look like a token on Elysium."); }
  }, [client, assetKey, me]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { refresh(); }, [refresh]);

  // Can this wallet bundle several transfers into one confirmation?
  useEffect(() => {
    setBundle(null);
    if (!isConnected) return;
    getCapabilities(config, { chainId: CHAIN }).then((c) => setBundle(["supported", "ready"].includes((c as { atomic?: { status?: string } })?.atomic?.status ?? ""))).catch(() => setBundle(false));
  }, [config, isConnected, me]);

  const parsed = useMemo(() => (info ? parseList(text, info.decimals, each, { exclude: asset?.kind === "token" ? [asset.address] : [] }) : null), [text, each, info, assetKey]); // eslint-disable-line react-hooks/exhaustive-deps
  // A changed list starts over.
  useEffect(() => { if (!running) setStatus({}); }, [text, each, assetKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const sym = info?.symbol ?? (native ? ELYSIUM.gas : "tokens");
  const short_ = parsed && info?.balance != null && info.balance < parsed.total;
  const todo = parsed?.rows.filter((r) => !["sent", "ok"].includes(status[r.line]?.s ?? "")) ?? [];
  const nOk = parsed?.rows.filter((r) => status[r.line]?.s === "ok").length ?? 0;
  const nFail = parsed?.rows.filter((r) => status[r.line]?.s === "fail").length ?? 0;
  const nSent = parsed?.rows.filter((r) => ["sent", "ok"].includes(status[r.line]?.s ?? "")).length ?? 0;
  const viaBatch = batch === "ready";
  const bundling = !viaBatch && !!bundle && useBundle;
  const confirms = viaBatch ? Math.ceil(todo.length / PER_TX) + (asset?.kind === "token" && todo.length ? 1 : 0) : bundling ? Math.ceil(todo.length / BUNDLE) : todo.length;

  /** One-time setup: deploys EARLY Batch Send through the standard CREATE2 deployer (address fixed by the code). */
  async function setup() {
    if (!client || !isConnected) return setErr("Connect your wallet first.");
    setErr(""); setDeploying(true);
    try {
      const dep = await client.getCode({ address: CREATE2_DEPLOYER });
      if (!dep || keccak256(dep) !== CREATE2_DEPLOYER_CODE_HASH) throw new Error("The standard deployer isn't on this network.");
      if (chainId !== CHAIN) await switchChain(config, { chainId: CHAIN });
      const hash = await sendTransaction(config, { chainId: CHAIN, to: CREATE2_DEPLOYER, data: concatHex([BATCH_SALT, BATCH_INITCODE]) });
      await waitForTransactionReceipt(config, { chainId: CHAIN, hash, timeout: 300_000 });
      await checkBatch();
      toast("One-transaction sends are on");
    } catch (e) { setErr(errMsg(e)); }
    finally { setDeploying(false); }
  }

  /** Through EARLY Batch Send: one exact approval (tokens), then 200 wallets per transaction, each checked by a simulation first. */
  async function sendViaBatch(rows: SendRow[]) {
    const a = asset!;
    if (a.kind === "token") {
      const need = rows.reduce((x, r) => x + r.amount, BigInt(0));
      const have = await client!.readContract({ address: a.address, abi: erc20Abi, functionName: "allowance", args: [me!, BATCH_SEND] });
      if (have < need) {
        setErr(`Step 1: approve exactly ${full(need, info!.decimals)} ${sym} for EARLY Batch Send in your wallet.`);
        const h = await writeContract(config, { chainId: CHAIN, address: a.address, abi: erc20Abi, functionName: "approve", args: [BATCH_SEND, need] });
        await waitForTransactionReceipt(config, { chainId: CHAIN, hash: h, timeout: 300_000 });
        setErr("");
      }
    }
    for (let i = 0; i < rows.length && !stop.current; i += PER_TX) {
      const chunk = rows.slice(i, i + PER_TX);
      const to = chunk.map((r) => r.to), amounts = chunk.map((r) => r.amount);
      const value = chunk.reduce((x, r) => x + r.amount, BigInt(0));
      mark(chunk, { s: "sending" });
      try {
        // Simulate first: a row that would fail is named before anything is signed.
        let hash: `0x${string}`;
        if (a.kind === "token") {
          await client!.simulateContract({ account: me!, address: BATCH_SEND, abi: BATCH_ABI, functionName: "sendToken", args: [a.address, to, amounts] });
          hash = await writeContract(config, { chainId: CHAIN, address: BATCH_SEND, abi: BATCH_ABI, functionName: "sendToken", args: [a.address, to, amounts] });
        } else {
          await client!.simulateContract({ account: me!, address: BATCH_SEND, abi: BATCH_ABI, functionName: "sendNative", args: [to, amounts], value });
          hash = await writeContract(config, { chainId: CHAIN, address: BATCH_SEND, abi: BATCH_ABI, functionName: "sendNative", args: [to, amounts], value });
        }
        mark(chunk, { s: "sent", hash });
        const rc = await waitForTransactionReceipt(config, { chainId: CHAIN, hash, timeout: 300_000 });
        mark(chunk, rc.status === "success" ? { s: "ok", hash } : { s: "fail", hash, err: "Reverted on-chain" });
        if (rc.status !== "success") { setErr("A batch reverted on-chain. Nothing in it was sent; check the list and resume."); break; }
      } catch (e) {
        const bad = /TransferFailed/.test(String((e as Error)?.message)) ? (e as { cause?: { data?: { args?: readonly bigint[] } } }).cause?.data?.args?.[0] : undefined;
        mark(chunk, cancelled(e) ? { s: "queued" } : { s: "fail", err: errMsg(e) });
        setErr(cancelled(e) ? "Paused: you cancelled in your wallet. Press Resume to continue."
          : bad != null ? `Paused: the transfer to line ${chunk[Number(bad)]?.line} would fail, so nothing in this batch was sent.` : `Paused: ${errMsg(e)}`);
        break;
      }
    }
  }

  const mark = (rows: SendRow[], st: St) => setStatus((s) => { const n = { ...s }; for (const r of rows) n[r.line] = st; return n; });
  const callFor = (r: SendRow) => asset!.kind === "native"
    ? { to: r.to, value: r.amount }
    : { to: asset!.address, data: encodeFunctionData({ abi: erc20Abi, functionName: "transfer", args: [r.to, r.amount] }) };

  async function start() {
    if (!asset || !info || !parsed || !todo.length) return;
    setErr("");
    if (!isConnected) return setErr("Connect your wallet first.");
    if (short_) return setErr(`Not enough ${sym}: you need ${full(parsed.total, info.decimals)}.`);
    stop.current = false; setRunning(true);
    try {
      if (chainId !== CHAIN) await switchChain(config, { chainId: CHAIN });
      if (viaBatch) await sendViaBatch(todo);
      else if (bundling) {
        for (let i = 0; i < todo.length && !stop.current; i += BUNDLE) {
          const chunk = todo.slice(i, i + BUNDLE);
          mark(chunk, { s: "sending" });
          try {
            const { id } = await sendCalls(config, { chainId: CHAIN, calls: chunk.map(callFor), forceAtomic: true });
            mark(chunk, { s: "sent" });
            waitForCallsStatus(config, { id, timeout: 300_000 }).then((r) => {
              const hash = r.receipts?.[r.receipts.length - 1]?.transactionHash;
              mark(chunk, r.status === "success" ? { s: "ok", hash } : { s: "fail", hash, err: "Reverted on-chain" });
            }).catch(() => mark(chunk, { s: "sent" }));
          } catch (e) {
            mark(chunk, cancelled(e) ? { s: "queued" } : { s: "fail", err: errMsg(e) });
            setErr(cancelled(e) ? "Paused: you cancelled in your wallet. Press Resume to continue." : `Paused: ${errMsg(e)}`);
            break;
          }
        }
      } else {
        for (const r of todo) {
          if (stop.current) break;
          mark([r], { s: "sending" });
          try {
            const hash = asset.kind === "native"
              ? await sendTransaction(config, { chainId: CHAIN, to: r.to, value: r.amount })
              : await writeContract(config, { chainId: CHAIN, address: asset.address, abi: erc20Abi, functionName: "transfer", args: [r.to, r.amount] });
            mark([r], { s: "sent", hash });
            waitForTransactionReceipt(config, { chainId: CHAIN, hash, timeout: 300_000 })
              .then((rc) => mark([r], rc.status === "success" ? { s: "ok", hash } : { s: "fail", hash, err: "Reverted on-chain" }))
              .catch(() => { /* still pending: leave as sent */ });
          } catch (e) {
            mark([r], cancelled(e) ? { s: "queued" } : { s: "fail", err: errMsg(e) });
            setErr(cancelled(e) ? "Paused: you cancelled in your wallet. Press Resume to continue." : `Paused at line ${r.line}: ${errMsg(e)}`);
            break;
          }
        }
      }
    } catch (e) { setErr(errMsg(e)); }
    finally { setRunning(false); refresh(); }
  }

  async function onFile(f: File | undefined) {
    if (!f) return;
    if (f.size > 200_000) return setErr("That file is too big. Keep it under 200 KB (500 rows).");
    setText(await f.text()); setFrom(f.name);
  }
  const leftover = parsed?.rows.filter((r) => !["sent", "ok"].includes(status[r.line]?.s ?? "")) ?? [];

  return (
    <div className="se-panel">
      <div className="se-grid">
        <div className="se-col">
          <div className="field">
            <label>What to send</label>
            <div className="se-seg" role="tablist">
              <button type="button" role="tab" aria-selected={!native} className={!native ? "on" : ""} onClick={() => setNative(false)} disabled={running}>A token</button>
              <button type="button" role="tab" aria-selected={native} className={native ? "on" : ""} onClick={() => setNative(true)} disabled={running}>{ELYSIUM.gas}</button>
            </div>
            {!native && <input className="inp mono" value={tokenIn} onChange={(e) => setTokenIn(e.target.value)} placeholder="Token address (0x…)" aria-label="Token address" spellCheck={false} disabled={running} />}
            {!native && !tokenIn && <span className="hint">e.g. <button type="button" className="se-link" onClick={() => setTokenIn(EARLY)}>$EARLY</button></span>}
            {infoErr && <span className="hint" style={{ color: "var(--down)" }}>{infoErr}</span>}
            {info && <span className="hint">{info.balance != null ? <>You have <b>{full(info.balance, info.decimals)} {sym}</b></> : <>Connect a wallet to see your {sym} balance.</>}</span>}
          </div>
          <div className="field">
            <label htmlFor="se-each">Amount per wallet <span className="req">if your list has no amounts</span></label>
            <input id="se-each" className="inp" value={each} onChange={(e) => setEach(e.target.value.replace(/[^\d.]/g, ""))} inputMode="decimal" placeholder={`e.g. 1000 ${sym}`} disabled={running} />
          </div>
          <div className="se-wallet"><WalletButton /></div>
        </div>
        <div className="se-col">
          <div className="field">
            <label htmlFor="se-list">Wallets {from && <span className="req">from {from}</span>}</label>
            <textarea id="se-list" className="inp mono se-list" value={text} onChange={(e) => { setText(e.target.value); setFrom(""); }} spellCheck={false} disabled={running}
              placeholder={"One per line: address, or address,amount\n0x4416…7c83,1000\n0x6abd…f14a,250"} />
            <span className="hint">CSV or plain list, up to {MAX_ROWS} wallets. <button type="button" className="se-link" onClick={() => fileRef.current?.click()} disabled={running}>Upload a CSV</button>
              <input ref={fileRef} type="file" accept=".csv,.txt,text/csv,text/plain" hidden onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ""; }} /></span>
          </div>
        </div>
      </div>

      {parsed && text.trim() && (
        <div className="se-check">
          <div className="se-sum">
            <div><b>{parsed.rows.length}</b><span>wallets</span></div>
            <div><b>{full(parsed.total, info!.decimals)}</b><span>{sym} total</span></div>
            <div className={short_ ? "bad" : ""}><b>{info!.balance != null ? (short_ ? "Not enough" : "✓ Covered") : "—"}</b><span>your balance</span></div>
            <div><b>{confirms}</b><span>wallet confirmation{confirms === 1 ? "" : "s"}</span></div>
          </div>
          {parsed.bad.length > 0 && (
            <details className="se-bad" open={parsed.bad.length <= 6}>
              <summary>{parsed.bad.length} line{parsed.bad.length === 1 ? "" : "s"} skipped</summary>
              <ul>{parsed.bad.slice(0, 100).map((b) => <li key={b.line}><b>Line {b.line}:</b> {b.why} <code>{b.text}</code></li>)}</ul>
            </details>
          )}
          {viaBatch && <p className="muted se-hint">⚡ One transaction per {PER_TX} wallets through EARLY Batch Send{asset?.kind === "token" ? ", after one approval for exactly the total" : ""}.</p>}
          {!viaBatch && isConnected && bundle != null && (
            bundle
              ? <label className="se-opt"><input type="checkbox" checked={useBundle} onChange={(e) => setUseBundle(e.target.checked)} disabled={running} /> Bundle {BUNDLE} transfers per confirmation (your wallet supports it)</label>
              : <p className="muted se-hint">Your wallet confirms one transfer at a time{parsed.rows.length > 20 ? ": wallets that bundle calls (like MetaMask smart accounts or Coinbase Smart Wallet) need far fewer clicks" : ""}.</p>
          )}
          <div className="se-actions">
            {running
              ? <button type="button" className="btn" onClick={() => { stop.current = true; }}>Pause after this one</button>
              : <button type="button" className="btn primary lg" disabled={!isConnected || !parsed.rows.length || !leftover.length || !!short_} onClick={start}>
                  {nSent ? `Resume: send the last ${leftover.length}` : `Send ${sym} to ${parsed.rows.length} wallet${parsed.rows.length === 1 ? "" : "s"}`}
                </button>}
            {!isConnected && <span className="muted se-hint">Connect your wallet to send.</span>}
          </div>
          {err && <div className="warn">{err}</div>}
          {Object.keys(status).length > 0 && (
            <div className="se-results">
              <div className="se-results-head">
                <b>{nOk} confirmed · {nSent - nOk} pending · {nFail} failed · {leftover.length - nFail} not sent</b>
                {leftover.length > 0 && !running && <button type="button" className="se-link" onClick={() => navigator.clipboard?.writeText(leftover.map((r) => `${r.to},${formatUnits(r.amount, info!.decimals)}`).join("\n")).then(() => toast("Unsent rows copied"))}>Copy unsent rows</button>}
              </div>
              <ol>
                {parsed.rows.map((r) => { const st = status[r.line]; return (
                  <li key={r.line} className={`st-${st?.s ?? "queued"}`}>
                    <span className="mono">{short(r.to)}</span><span>{full(r.amount, info!.decimals)} {sym}</span>
                    <span className="se-st">{st?.hash ? <a href={explorerTx(st.hash)} target="_blank" rel="noopener noreferrer">{st.s === "ok" ? "✓ Confirmed" : st.s === "fail" ? "✕ Failed" : "Pending"} ↗</a> : st?.s === "sending" ? "Confirm in wallet…" : st?.s === "fail" ? `✕ ${st.err ?? "Failed"}` : "Not sent"}</span>
                  </li>
                ); })}
              </ol>
            </div>
          )}
        </div>
      )}
      {batch === "missing" && (
        <div className="se-setup">
          <div><b>⚡ Switch on one-transaction sends</b><span>A one-time setup for everyone: deploys EARLY Batch Send (no owner, no fees, holds nothing) so 200 wallets go out in one transaction. Costs one transaction of gas, once.</span></div>
          <button type="button" className="btn" onClick={setup} disabled={deploying || !isConnected}>{deploying ? "Setting up…" : isConnected ? "Set it up" : "Connect a wallet"}</button>
        </div>
      )}
      <p className="muted se-note">{viaBatch
        ? <>Free: no fees. Tokens move straight from your wallet to each wallet through <a href={explorerAddr(BATCH_SEND)} target="_blank" rel="noopener noreferrer">EARLY Batch Send ↗</a>, which only pulls from whoever sends and never holds anything. Test with one or two wallets first.</>
        : <>Free: no fees. Every transfer goes straight from your wallet to theirs, with no approvals. Test with one or two wallets first, and keep this tab open until it finishes.</>}</p>
    </div>
  );
}

/* ---------- Page ---------- */

function SocialEngine() {
  const [preset, setPreset] = useState<{ text: string; from: string; key: number } | null>(null);
  const sendTo = (addrs: string[], from: string) => {
    setPreset({ text: addrs.join("\n"), from, key: Date.now() });
    document.getElementById("send")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  return (
    <>
      <section className="se-hero">
        <div className="se-hero-glow" aria-hidden />
        <div className="eyebrow live"><i />Social Engine · Elysium</div>
        <h1>See who&apos;s holding.<br /><span className="dim">Reach them all at once.</span></h1>
        <p className="lead">Paste any Montra token to see its top holders, with pump.fun and Fomo wallets lit up. Then send them tokens in one go, free.</p>
        <div className="ctas">
          <a className="btn primary lg" href="#holders">See who&apos;s holding</a>
          <a className="btn lg" href="#send">Batch send, free</a>
        </div>
      </section>

      <section className="blk se-sec" id="holders">
        <div className="sh"><div className="eyebrow">Holders</div><h2>Who holds it</h2></div>
        <Holders onSend={sendTo} />
      </section>

      <section className="blk se-sec" id="send">
        <div className="sh"><div className="eyebrow">Batch sender</div><h2>Send to a list of wallets</h2></div>
        <Sender preset={preset} />
      </section>
    </>
  );
}

export default function Page() {
  return <Suspense fallback={<section className="blk"><div className="empty">Loading…</div></section>}><SocialEngine /></Suspense>;
}
