// Coins launched from the Inkubator. POST records one after checking it on chain; GET lists them with live numbers from
// Hookit. A coin only gets in if Hookit's own launch contract made it, its logo was uploaded here, and its fees fit our
// limits, so nobody can add someone else's coin to the list.
import { NextResponse } from "next/server";
import { getAddress, isAddress, type Address } from "viem";
import { FUNDS, HIDDEN_COINS, HOOKIT, LAUNCH_OPEN } from "../../../inkubator/_lib/config";
import { MAX_TOTAL, total } from "../../../inkubator/_lib/fees";
import { bad, body, limited, ok, sameOrigin, str } from "../../../inkubator/_lib/guard";
import { ink } from "../../../inkubator/_lib/ink";
import { cleanHandle, cleanName, cleanTicker, factoryAbi, forwardAbi, ourLogo, readMetadata, readSplit, tokenAbi } from "../../../inkubator/_lib/launch";
import { K, count, kv, kvMany, storeOn, type Coin } from "../../../inkubator/_lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

type Live = { marketCap: number | null; volume24h: number | null };
const live = new Map<string, { at: number; v: Live }>();
async function numbers(token: string): Promise<Live> {
  const hit = live.get(token);
  if (hit && Date.now() - hit.at < 60_000) return hit.v;
  try {
    const r = await fetch(`https://www.hookit.fun/api/launches/${token}`, { signal: AbortSignal.timeout(4000), cache: "no-store" });
    const p = ((await r.json()) as { pool?: { marketCap?: unknown; volume24h?: unknown } }).pool;
    const n = (v: unknown) => (v != null && Number.isFinite(Number(v)) ? Number(v) : null);
    const v = { marketCap: n(p?.marketCap), volume24h: n(p?.volume24h) };
    live.set(token, { at: Date.now(), v });
    return v;
  } catch { return hit?.v ?? { marketCap: null, volume24h: null }; }
}

/** `?all=1` lists every coin without prices, for the team's payout tool. */
export async function GET(req: Request) {
  if (!storeOn()) return ok({ coins: [], count: 0 });
  try {
    const list = (await kv<string[]>("ZREVRANGE", K.coins, 0, 199)).filter((t) => !HIDDEN_COINS.includes(t));
    const all = new URL(req.url).searchParams.has("all"), show = all ? list : list.slice(0, 24);
    const raw = show.length ? await kv<(string | null)[]>("HMGET", K.coin, ...show) : [];
    const coins = raw.flatMap((r) => {
      if (!r) return [];
      const c = JSON.parse(r) as Coin;
      delete c.ref; // whoever is named didn't agree to be shown here, so only the owner export has it
      return [c];
    });
    const nums = all ? [] : await Promise.all(coins.map((c) => numbers(c.token.toLowerCase())));
    return NextResponse.json({ coins: coins.map((c, i) => ({ ...c, ...nums[i] })), count: list.length }, { headers: { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=120" } });
  } catch { return bad("Couldn't load launches. Try again in a minute.", 503); }
}

export async function POST(req: Request) {
  if (!sameOrigin(req)) return bad("Not available.", 403);
  if (!LAUNCH_OPEN) return bad("Coin launches aren't open yet.", 403);
  if (!storeOn()) return bad("The launch list isn't connected yet.", 503);
  const t = str((await body(req))?.token);
  if (!isAddress(t, { strict: false })) return bad("That isn't a token address.");
  const token = getAddress(t), key = token.toLowerCase();
  try {
    if (await limited(req, "record", 30)) return bad("Too many tries. Wait ten minutes and try again.", 429);
    if (await kv<string | null>("HGET", K.coin, key)) return ok({ ok: true });
    const id = await ink.readContract({ address: HOOKIT.factory, abi: factoryAbi, functionName: "tokenLaunchId", args: [token] });
    if (!id) return bad("We can't find that launch on Hookit yet. If you just launched, try again in a few seconds.", 404);
    const [info, name, symbol, uri, fwd] = await Promise.all([
      ink.readContract({ address: HOOKIT.factory, abi: factoryAbi, functionName: "launches", args: [id] }),
      ink.readContract({ address: token, abi: tokenAbi, functionName: "name" }),
      ink.readContract({ address: token, abi: tokenAbi, functionName: "symbol" }),
      ink.readContract({ address: token, abi: tokenAbi, functionName: "metadataURI" }),
      ink.readContract({ address: HOOKIT.feeForward, abi: forwardAbi, functionName: "state", args: [token] }).then((s) => ({ recipients: s[7] as readonly Address[], shares: s[8] })).catch(() => null),
    ]);
    const meta = readMetadata(uri), logo = ourLogo(meta);
    if (info.token.toLowerCase() !== key || !logo || !(await kv<number>("EXISTS", K.logo(logo)))) return bad("That coin wasn't launched from the Inkubator.", 403);
    const { split, other } = readSplit(info.bitmask, fwd, FUNDS);
    if (other || total(split) > MAX_TOTAL) return bad("That coin's fees weren't set by the Inkubator.", 403);
    const coin: Coin = { token, name: cleanName(name), symbol: cleanTicker(symbol), logo, creator: info.creator, at: Number(info.launchedAt), split, other, ref: (typeof meta?.referrer === "string" && cleanHandle(meta.referrer)) || undefined };
    const [added] = await kvMany([["HSETNX", K.coin, key, JSON.stringify(coin)], ["ZADD", K.coins, "NX", coin.at, key], ["PERSIST", K.logo(logo)]]);
    if (Number(added) === 1) await count("launched");
    return ok({ ok: true });
  } catch (e) {
    console.error("inkubator record", (e as Error).message);
    return bad("Couldn't check that coin on Ink. Try again in a few seconds.", 503);
  }
}
