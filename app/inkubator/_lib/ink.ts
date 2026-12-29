import "server-only";
/* Read-only wallet checks: Ink history and holdings, plus how active a trading wallet is. */
import { createHash } from "node:crypto";
import { createPublicClient, defineChain, erc20Abi, fallback, formatUnits, http, type Address } from "viem";
import { HOLDINGS, INK_ID, MULTICALL3, RPCS } from "./config";
import type { Boost, BoostKey, Holding, InkStats } from "./score";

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
const EVM = [RPCS[0], "https://mainnet.base.org", "https://ethereum-rpc.publicnode.com"];
const SOL = ["https://api.mainnet-beta.solana.com", "https://solana-rpc.publicnode.com"];

export const isEvm = (a: string) => /^0x[0-9a-fA-F]{40}$/.test(a);
const B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
/** A Solana address is 32 bytes in base 58. */
export function isSolana(a: string) {
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(a)) return false;
  let n = BigInt(0);
  for (const c of a) n = n * BigInt(58) + BigInt(B58.indexOf(c));
  const zeros = a.match(/^1*/)![0].length;
  const bytes = n === BigInt(0) ? 0 : Math.ceil(n.toString(16).length / 2);
  return zeros + bytes === 32;
}
export const isName = (a: string) => /^@?[A-Za-z0-9_.]{2,30}$/.test(a) && !/^0x/i.test(a);
export const fits = (k: BoostKey, a: string) => (k === "opensea" ? isEvm(a) : k === "pump" ? isSolana(a) : isEvm(a) || isSolana(a) || isName(a));

/* Pump.fun keeps a small account on Solana for each wallet that buys there, at an address worked out from the wallet. If
   that account exists, the wallet has traded on Pump.fun. Read straight from the chain, no Pump.fun login or key. */
const PUMP = "6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P";
const bytes = (a: string) => { let n = BigInt(0); for (const c of a) n = n * BigInt(58) + BigInt(B58.indexOf(c)); return Buffer.from(n.toString(16).padStart(64, "0"), "hex"); };
const base58 = (b: Buffer) => { let n = BigInt("0x" + b.toString("hex")), s = ""; while (n > BigInt(0)) { s = B58[Number(n % BigInt(58))] + s; n /= BigInt(58); } for (const x of b) { if (x) break; s = "1" + s; } return s; };
const P = (BigInt(1) << BigInt(255)) - BigInt(19);
const pow = (b: bigint, e: bigint) => { let r = BigInt(1); for (b %= P; e > BigInt(0); e >>= BigInt(1)) { if (e & BigInt(1)) r = (r * b) % P; b = (b * b) % P; } return r; };
const D = ((P - BigInt(121665)) * pow(BigInt(121666), P - BigInt(2))) % P;
/** Whether 32 bytes are a point on ed25519. Program addresses are the ones that aren't. */
export function onCurve(b: Buffer) {
  const y = BigInt("0x" + Buffer.from(b).reverse().toString("hex")) & ((BigInt(1) << BigInt(255)) - BigInt(1));
  if (y >= P) return false;
  const y2 = (y * y) % P, u = (y2 + P - BigInt(1)) % P, v = (D * y2 + BigInt(1)) % P, x2 = (u * pow(v, P - BigInt(2))) % P;
  return x2 === BigInt(0) ? !(b[31] & 128) : pow(x2, (P - BigInt(1)) / BigInt(2)) === BigInt(1);
}
export function pumpRecord(wallet: string) {
  for (let i = 255; i >= 0; i--) {
    const h = createHash("sha256").update(Buffer.concat([Buffer.from("user_volume_accumulator"), bytes(wallet), Buffer.from([i]), bytes(PUMP), Buffer.from("ProgramDerivedAddress")])).digest();
    if (!onCurve(h)) return base58(h);
  }
  return "";
}

/** How active a wallet is, and for Pump.fun whether it has a trading record there. */
export async function trades(k: BoostKey, a: string): Promise<Pick<Boost, "s" | "n" | "pump">> {
  if (isEvm(a)) {
    const r = await Promise.allSettled(EVM.map((u) => rpc(u, "eth_getTransactionCount", [a, "latest"])));
    const n = r.reduce((t, x) => t + (x.status === "fulfilled" ? Number(x.value) || 0 : 0), 0);
    return n > 0 ? { s: "ok", n } : { s: r.some((x) => x.status === "rejected") ? "unchecked" : "empty" };
  }
  for (const u of SOL) {
    try {
      const [n, rec] = await Promise.all([
        rpc(u, "getSignaturesForAddress", [a, { limit: 200 }]).then((x) => (x as unknown[]).length),
        k === "pump" ? rpc(u, "getAccountInfo", [pumpRecord(a), { encoding: "base64" }]).then((x) => (x as { value?: { owner?: string } | null })?.value?.owner === PUMP) : undefined,
      ]);
      return n || rec ? { s: "ok", n: Math.max(n, 1), ...(k === "pump" && { pump: rec }) } : { s: "empty" };
    } catch {}
  }
  return { s: "unchecked" };
}
