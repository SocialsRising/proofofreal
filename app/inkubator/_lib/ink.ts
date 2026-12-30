import "server-only";
/* Read-only wallet checks: Ink history and holdings, plus how active a trading wallet is. */
import { createPublicClient, defineChain, erc20Abi, fallback, formatUnits, http, type Address } from "viem";
import { HOLDINGS, INK_ID, MULTICALL3, RPCS } from "./config";
import type { Boost, Holding, InkStats } from "./score";

const chain = defineChain({ id: INK_ID, name: "Ink", nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 }, rpcUrls: { default: { http: RPCS } }, contracts: { multicall3: { address: MULTICALL3 } } });
export const ink = createPublicClient({ chain, transport: fallback(RPCS.map((u) => http(u, { timeout: 9_000, retryCount: 1, batch: { batchSize: 20, wait: 8 } }))) });

/** Ink makes about one block a second, so "N days ago" is N × 86,400 blocks back. */
export async function inkStats(w: Address): Promise<InkStats> {
  const now = await ink.getBlockNumber();
  const marks = [30, 90, 180, 365] as const;
  const [txs, ...then] = await Promise.all([
    ink.getTransactionCount({ address: w }),
    // A block we can't read counts as "no activity yet", never as extra points.
    ...marks.map((d) => { const b = now - BigInt(d * 86_400); return b > BigInt(0) ? ink.getTransactionCount({ address: w, blockNumber: b }).catch(() => 0) : Promise.resolve(0); }),
  ]);
  let since: InkStats["since"] = 0;
  marks.forEach((d, i) => { if (then[i] > 0) since = d; });
  return { txs, since };
}

let prices: { at: number; p: Map<string, number> } | null = null;
async function usdPrices() {
  if (prices && Date.now() - prices.at < 10 * 60_000) return prices.p;
  const list = HOLDINGS.flatMap((h) => (h.token ? [h.token] : []));
  try {
    const r = await fetch(`https://api.dexscreener.com/tokens/v1/ink/${list.join(",")}`, { signal: AbortSignal.timeout(7000) });
    const j = (await r.json()) as { baseToken?: { address?: string }; priceUsd?: string; liquidity?: { usd?: number } }[];
    // use each token's deepest pool, so a tiny fake pool can't set the price
    const best = new Map<string, { liq: number; usd: number }>();
    for (const x of Array.isArray(j) ? j : []) {
      const a = x.baseToken?.address?.toLowerCase(), usd = Number(x.priceUsd), liq = Number(x.liquidity?.usd ?? 0);
      if (a && usd > 0 && liq > (best.get(a)?.liq ?? -1)) best.set(a, { liq, usd });
    }
    if (best.size) prices = { at: Date.now(), p: new Map([...best].map(([a, b]) => [a, b.usd])) };
  } catch {}
  return prices?.p ?? new Map<string, number>();
}

export async function holdings(w: Address): Promise<Holding[]> {
  const calls = HOLDINGS.flatMap((h) => [h.token, h.nft].filter((a): a is Address => !!a));
  const [res, usd] = await Promise.all([
    ink.multicall({ allowFailure: true, contracts: calls.map((address) => ({ address, abi: erc20Abi, functionName: "balanceOf", args: [w] }) as const) }),
    usdPrices(),
  ]);
  if (res.every((r) => r.status !== "success")) throw new Error("holdings");
  const bal = new Map(calls.map((a, i) => [a, res[i].status === "success" ? (res[i].result as bigint) : BigInt(0)]));
  return HOLDINGS.map((h) => {
    const t = h.token ? bal.get(h.token)! : BigInt(0), price = h.token ? usd.get(h.token.toLowerCase()) : undefined;
    return { key: h.key, name: h.name, max: h.max, has: t > BigInt(0), nfts: h.nft ? Number(bal.get(h.nft)! > BigInt(9999) ? BigInt(9999) : bal.get(h.nft)!) : 0, usd: t > BigInt(0) && price != null ? Math.round(Number(formatUnits(t, 18)) * price * 100) / 100 : t > BigInt(0) ? null : 0 };
  });
}

const rpc = async (url: string, method: string, params: unknown[]) => {
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }), signal: AbortSignal.timeout(7000), cache: "no-store" });
  const j = (await r.json()) as { result?: unknown };
  if (j.result === undefined) throw new Error("rpc");
  return j.result;
};
const EVM = [RPCS[0], "https://mainnet.base.org", "https://ethereum-rpc.publicnode.com", "https://bsc-rpc.publicnode.com"];

export const isEvm = (a: string) => /^0x[0-9a-fA-F]{40}$/.test(a);

/** How active a wallet is, counted on Ink, Base, Ethereum and BNB Chain. */
export async function trades(a: string): Promise<Pick<Boost, "s" | "n">> {
  const r = await Promise.allSettled(EVM.map((u) => rpc(u, "eth_getTransactionCount", [a, "latest"])));
  const n = r.reduce((t, x) => t + (x.status === "fulfilled" ? Number(x.value) || 0 : 0), 0);
  return n > 0 ? { s: "ok", n } : { s: r.some((x) => x.status === "rejected") ? "unchecked" : "empty" };
}
