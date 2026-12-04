// Montra Maxi Test score: X followers (public, via vxtwitter/fxtwitter) + the wallet's MONTRA, EARLY, MOAN and top-15
// Montra token balances (read from Elysium). Returns the breakdown and a signed share link. Nothing is signed on-chain.
// When the board store is connected, the result (with the wallet) is kept for 3 days so the person can enter the
// board by posting it, and the share link is a short /montramaxi/<id>. The wallet never goes in a share link; it shows
// on the public board only if the person enters.
import { NextResponse } from "next/server";
import { createPublicClient, erc20Abi, formatUnits, http, isAddress } from "viem";
import { elysium } from "../../../launchpad/_lib/chains";
import { EARLY, MONTRA, MOAN, PATH, SITE, bagLevel, cleanHandle, earlyLevel, levelDb, moanLevel, montraLevel, score, tierFor, topPercent, xLevel, type Bag, type Level, type Result } from "../../../montramaxi/_lib/maxi";
import { randomBytes } from "node:crypto";
import { K, PENDING_TTL, SHORT_TTL, boardScore, kv, kvMany, storeOn, type Entry, type Pending } from "../../../montramaxi/_lib/store";
import { sign } from "../../../montramaxi/_lib/sign";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MULTICALL3 = "0xcA11bde05977b3631167028862bE2a173976CA11" as const;
const client = createPublicClient({ chain: elysium, transport: http("https://rpc.elysium.kinetiq.xyz", { timeout: 10_000, retryCount: 2 }) });

type XProfile = { handle: string; name: string; followers: number; avatar: string };
const xCache = new Map<string, { at: number; p: XProfile | null }>();

/** Public X profile: vxtwitter first, fxtwitter as a fallback. Null when neither answers. */
async function xProfile(handle: string): Promise<XProfile | null> {
  const hit = xCache.get(handle.toLowerCase());
  if (hit && Date.now() - hit.at < 15 * 60_000) return hit.p;
  const get = (u: string) => fetch(u, { signal: AbortSignal.timeout(7000), headers: { accept: "application/json" } }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  let p: XProfile | null = null;
  const vx = await get(`https://api.vxtwitter.com/${handle}`) as { screen_name?: string; name?: string; followers_count?: number; profile_image_url?: string } | null;
  if (vx?.screen_name && typeof vx.followers_count === "number") p = { handle: vx.screen_name, name: vx.name ?? vx.screen_name, followers: vx.followers_count, avatar: vx.profile_image_url ?? "" };
  if (!p) {
    const fx = await get(`https://api.fxtwitter.com/${handle}`) as { user?: { screen_name?: string; name?: string; followers?: number; avatar_url?: string } } | null;
    const u = fx?.user;
    if (u?.screen_name && typeof u.followers === "number") p = { handle: u.screen_name, name: u.name ?? u.screen_name, followers: u.followers, avatar: u.avatar_url ?? "" };
  }
  if (p || !hit) xCache.set(handle.toLowerCase(), { at: Date.now(), p });
  return p;
}

/** "2127…/abc_400x400.jpg" from a pbs.twimg.com profile image URL, or "". */
function avatarPath(url: string) {
  const m = url.match(/^https:\/\/pbs\.twimg\.com\/profile_images\/(\d+\/[A-Za-z0-9_-]+?)(?:_normal|_bigger|_mini|_200x200|_400x400)?\.(jpg|jpeg|png)$/);
  return m ? `${m[1]}_400x400.${m[2]}` : "";
}

/** Montra's top tokens by market cap (other than MONTRA, EARLY and MOAN, which score on their own), cached for 10 minutes. */
let topCache: { at: number; list: { address: `0x${string}`; symbol: string }[] } | null = null;
async function topTokens() {
  if (topCache && Date.now() - topCache.at < 10 * 60_000) return topCache.list;
  const d = await fetch("https://api.montramarkets.xyz/api/tokens?sort=mcap&limit=20", { signal: AbortSignal.timeout(8000) }).then((r) => r.json()).catch(() => null) as { tokens?: { address: string; symbol: string }[] } | null;
  const list = (d?.tokens ?? []).filter((t) => isAddress(t.address) && !([MONTRA, EARLY, MOAN] as string[]).includes(t.address.toLowerCase()))
    .slice(0, 15).map((t) => ({ address: t.address.toLowerCase() as `0x${string}`, symbol: String(t.symbol).slice(0, 12) }));
  if (list.length) topCache = { at: Date.now(), list };
  return list.length ? list : topCache?.list ?? [];
}

async function balances(wallet: `0x${string}`) {
  const top = await topTokens();
  const tokens = [MONTRA, EARLY, MOAN, ...top.map((t) => t.address)] as `0x${string}`[];
  const res = await client.multicall({
    multicallAddress: MULTICALL3, allowFailure: true,
    contracts: tokens.flatMap((address) => [
      { address, abi: erc20Abi, functionName: "balanceOf", args: [wallet] } as const,
      { address, abi: erc20Abi, functionName: "decimals" } as const,
    ]),
  });
  const amt = (i: number) => {
    const b = res[i * 2], d = res[i * 2 + 1];
    return b.status === "success" ? Number(formatUnits(b.result as bigint, d.status === "success" ? Number(d.result) : 18)) : 0;
  };
  const bags: Bag[] = top.map((t, k) => ({ symbol: t.symbol, address: t.address, amount: amt(k + 3), db: 0 }))
    .map((b) => ({ ...b, db: levelDb(bagLevel(b.amount)) })).filter((b) => b.db > 0).sort((a, b) => b.db - a.db || b.amount - a.amount);
  return { montra: amt(0), early: amt(1), moan: amt(2), bags };
}

const B62 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
/** 7 random base-62 characters for a short share link. */
const shortId = () => Array.from(randomBytes(7), (b) => B62[b % 62]).join("");

/** Everyone who takes the test goes on the board with their latest reading, so they see their rank right away. Posting
    (the enter route) is what claims the airdrop. A wallet already on the board under another handle stays theirs: this
    entry shows without it. A post already verified carries over to the new reading. */
async function joinBoard(p: Pending) {
  const h = p.r.h.toLowerCase();
  let w = p.w;
  if (w) {
    const got = await kv<string | null>("SET", K.wallet(w), h, "NX");
    if (got !== "OK" && (await kv<string | null>("GET", K.wallet(w))) !== h) w = "";
  }
  const oldRaw = await kv<string | null>("HGET", K.entries, h);
  const old = oldRaw ? (JSON.parse(oldRaw) as Entry) : null;
  const at = Math.floor(Date.now() / 1000);
  const entry: Entry = { ...p, w, post: old?.post ?? "", at };
  const cmds: (string | number)[][] = [["HSET", K.entries, h, JSON.stringify(entry)], ["ZADD", K.board, boardScore(p.r.s, at), h]];
  if (old?.w && old.w !== w) cmds.push(["EVAL", "if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) end return 0", 1, K.wallet(old.w), h]);
  cmds.push(["ZREVRANK", K.board, h], ["ZCARD", K.board]);
  const out = (await kvMany(cmds))!;
  return { rank: Number(out[out.length - 2]) + 1, total: Number(out[out.length - 1]), posted: !!entry.post };
}

// POST so the wallet address never sits in a URL or a log line.
export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { x?: unknown; w?: unknown; fr?: unknown };
  const q = { get: (k: "x" | "w" | "fr") => (typeof body[k] === "string" || typeof body[k] === "number" ? String(body[k]) : null) };
  const handle = cleanHandle(q.get("x") ?? "");
  if (!handle) return NextResponse.json({ error: "Enter your X handle, like @mememaxxers." }, { status: 400 });
  const w = (q.get("w") ?? "").trim();
  if (w && !isAddress(w, { strict: false })) return NextResponse.json({ error: "That wallet address doesn't look right (0x… 40 characters)." }, { status: 400 });
  const fr = q.get("fr");

  const [x, bal] = await Promise.all([
    xProfile(handle),
    w ? balances(w.toLowerCase() as `0x${string}`).catch(() => null) : Promise.resolve(null),
  ]);
  if (w && !bal) return NextResponse.json({ error: "Couldn't read that wallet on Elysium right now. Try again in a minute." }, { status: 503 });
  // X couldn't be read: ask for the follower range instead (honor system) rather than failing the test.
  if (!x && (fr == null || !/^[0-3]$/.test(fr))) return NextResponse.json({ needFollowers: true, handle });

  const xl: Level = x ? xLevel(x.followers) : (Number(fr) as Level);
  const m = bal ? montraLevel(bal.montra) : 0, e = bal ? earlyLevel(bal.early) : 0, mo = bal ? moanLevel(bal.moan) : 0;
  const { parts, total } = score({ handle: x?.handle ?? handle, x: xl, montra: m, early: e, moan: mo, bags: bal?.bags ?? [], followers: x?.followers ?? null, montraAmt: bal?.montra ?? 0, earlyAmt: bal?.early ?? 0, moanAmt: bal?.moan ?? 0 });
  const tier = tierFor(total);
  const result: Result = {
    v: 1, h: x?.handle ?? handle, n: (x?.name ?? handle).replace(/[\u0000-\u001f]/g, "").slice(0, 32), a: x ? avatarPath(x.avatar) : "",
    s: total, t: tier.key, p: parts.map((p) => p.db), ts: Math.floor(Date.now() / 1000),
  };
  // "Top X%": how many of everyone tested (latest score per handle) moan louder.
  const rank = (await kvMany([["INCR", K.tests], ["ZADD", K.all, total, result.h.toLowerCase()], ["ZCOUNT", K.all, `(${total}`, "+inf"], ["ZCARD", K.all]]).catch(() => null)) as [number, number, number, number] | null;
  if (rank && Number(rank[3]) > 0) result.q = topPercent(total, Number(rank[2]) || 0, Number(rank[3]));
  const r = sign(result);
  // Keep this result (privately) so posting it can enter the board, and give it a short share link.
  const pending: Pending = { r: result, w: w.toLowerCase(), xs: !x, montra: bal?.montra ?? 0, early: bal?.early ?? 0, moan: bal?.moan ?? 0 };
  const id = shortId();
  const saved = r ? await kvMany([["SET", K.pending(result.h), JSON.stringify(pending), "EX", PENDING_TTL], ["SET", K.short(id), r, "EX", SHORT_TTL]]).catch(() => null) : null;
  const spot = r ? await joinBoard(pending).catch(() => null) : null;
  return NextResponse.json({
    result, r, parts, wallet: !!w, board: storeOn(), rank: spot?.rank ?? null, total: spot?.total ?? null, posted: spot?.posted ?? false,
    holdings: bal, followers: x?.followers ?? null, xFound: !!x,
    shareUrl: saved ? `${SITE}${PATH}/${id}` : r ? `${SITE}${PATH}?r=${r}` : `${SITE}${PATH}`,
  }, { headers: { "Cache-Control": "private, no-store" } });
}
