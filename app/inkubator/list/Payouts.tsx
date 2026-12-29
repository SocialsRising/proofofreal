"use client";
/* Hookit holds the $CRACK and blue chip shares until someone asks it to pay them out. This finds what's waiting across our
   coins and pays it in one transaction. Anyone may press it: the ETH can only go to each coin's fund wallets. */
import { useCallback, useEffect, useState } from "react";
import { encodeFunctionData, parseAbi, type Address } from "viem";
import { useAccount } from "wagmi";
import { readContracts, simulateContract, switchChain, waitForTransactionReceipt, writeContract } from "wagmi/actions";
import { useOpenWallet } from "../_components/Wallet";
import { api, eth, plainError } from "../_lib/client";
import { FUNDS, HOOKIT, INK_ID, MULTICALL3, short } from "../_lib/config";
import { forwardAbi } from "../_lib/launch";
import type { Coin } from "../_lib/store";
import { inkWagmi } from "../_lib/wagmi";

const batchAbi = parseAbi(["struct Call { address target; bool allowFailure; bytes callData; }", "struct Result { bool success; bytes returnData; }", "function aggregate3(Call[] calls) payable returns (Result[] results)"]);
const NONE = BigInt(0), PER_GO = 20;
type Due = { token: Address; crack: bigint; blue: bigint };
const sum = (l: bigint[]) => l.reduce((a, b) => a + b, NONE);

export function Payouts() {
  const [due, setDue] = useState<Due[] | null>(null), [msg, setMsg] = useState(""), [busy, setBusy] = useState("");
  const { address, connector } = useAccount(), openWallet = useOpenWallet();
  const load = useCallback(async () => {
    const { coins } = await api<{ coins: Coin[] }>(`launches?all=1&t=${Date.now()}`);
    const list = coins.filter((c) => c.split.crack || c.split.blue).map((c) => c.token as Address);
    const ask = (to: Address | null) => (to ? readContracts(inkWagmi, { allowFailure: false, contracts: list.map((t) => ({ address: HOOKIT.feeForward, abi: forwardAbi, functionName: "claimable" as const, args: [t, to] as const, chainId: INK_ID as 57073 })) }) : Promise.resolve(list.map(() => NONE)));
    const [crack, blue] = list.length ? await Promise.all([ask(FUNDS.crack), ask(FUNDS.blue)]) : [[], []];
    setDue(list.map((token, i) => ({ token, crack: crack[i], blue: blue[i] })).filter((d) => d.crack + d.blue > NONE).sort((a, b) => (b.crack + b.blue > a.crack + a.blue ? 1 : -1)));
  }, []);
  useEffect(() => { load().catch(() => setMsg("Couldn't read the waiting fees. Reload in a minute.")); }, [load]);

  async function pay() {
    if (!address || !connector) return openWallet();
    if (!due?.length) return;
    setMsg(""); setBusy("Confirm in your wallet");
    try {
      if ((await connector.getChainId().catch(() => 0)) !== INK_ID) await switchChain(inkWagmi, { chainId: INK_ID, connector: connector as never });
      const calls = due.slice(0, PER_GO).map((d) => ({ target: HOOKIT.feeForward, allowFailure: true, callData: encodeFunctionData({ abi: forwardAbi, functionName: "forward", args: [d.token] }) }));
      const { request } = await simulateContract(inkWagmi, { address: MULTICALL3, abi: batchAbi, functionName: "aggregate3", args: [calls], account: address, chainId: INK_ID, connector: connector as never });
      const hash = await writeContract(inkWagmi, request);
      setBusy("Paying out…");
      const r = await waitForTransactionReceipt(inkWagmi, { hash, chainId: INK_ID, timeout: 120_000 });
      setMsg(r.status === "success" ? "Paid out to the fund wallets." : "That didn't go through. Nothing moved.");
      await load();
    } catch (e) { setMsg(plainError(e)); }
    setBusy("");
  }
  const crack = sum(due?.map((d) => d.crack) ?? []), blue = sum(due?.map((d) => d.blue) ?? []);
  return (
    <div className="panel">
      <h2>Fund payouts</h2>
      <p className="soft">Hookit holds the $CRACK and blue chip shares until someone sends them on. This pays every waiting coin into your two fund wallets. You only pay gas.</p>
      {due && <ul className="split-list">
        <li><span className="sw s-crack" aria-hidden />$CRACK fund{FUNDS.crack && `, ${short(FUNDS.crack)}`}<b className="num">{eth(crack)}</b></li>
        <li><span className="sw s-blue" aria-hidden />Blue chip fund{FUNDS.blue && `, ${short(FUNDS.blue)}`}<b className="num">{eth(blue)}</b></li>
      </ul>}
      <button type="button" className="btn main" onClick={pay} disabled={!!busy || !due?.length}>{busy || (!due ? "Checking…" : !due.length ? "Nothing to pay out yet" : address ? "Pay out now" : "Connect wallet")}</button>
      {msg && <p className="soft" role="status">{msg}</p>}
    </div>
  );
}
