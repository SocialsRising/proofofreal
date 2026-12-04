// Montra Maxi board entry: the person pastes the link to their post. The post must be by that X account, mention the
// test or $MOAN, and be from the event; then their saved result goes on the board (and, with a wallet, the airdrop list).
import { NextResponse } from "next/server";
import { EVENT_START, cleanHandle } from "../../../montramaxi/_lib/maxi";
import { K, boardScore, kv, kvMany, storeOn, type Entry, type Pending } from "../../../montramaxi/_lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });

/** The post's id from an x.com / twitter.com link (or a bare id). */
function postId(raw: string) {
  const s = raw.trim();
  const m = s.match(/^https?:\/\/(?:www\.|mobile\.)?(?:x|twitter)\.com\/(?:[A-Za-z0-9_]{1,15}|i(?:\/web)?)\/status(?:es)?\/(\d{5,25})/i) ?? s.match(/^(\d{5,25})$/);
  return m ? m[1] : null;
}

type Post = { author: string; text: string; at: number };
/** Public post lookup: vxtwitter first, fxtwitter as a fallback. */
async function post(id: string): Promise<Post | null> {
  const get = (u: string) => fetch(u, { signal: AbortSignal.timeout(7000), headers: { accept: "application/json" } }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const vx = await get(`https://api.vxtwitter.com/i/status/${id}`) as { user_screen_name?: string; text?: string; date_epoch?: number } | null;
  if (vx?.user_screen_name) return { author: vx.user_screen_name, text: vx.text ?? "", at: Number(vx.date_epoch) || 0 };
  const fx = await get(`https://api.fxtwitter.com/status/${id}`) as { tweet?: { author?: { screen_name?: string }; text?: string; created_timestamp?: number } } | null;
  const t = fx?.tweet;
  if (t?.author?.screen_name) return { author: t.author.screen_name, text: t.text ?? "", at: Number(t.created_timestamp) || 0 };
  return null;
}

export async function POST(req: Request) {
  if (!storeOn()) return bad("The board isn't open yet.", 503);
  const body = (await req.json().catch(() => ({}))) as { x?: unknown; url?: unknown };
  const h = cleanHandle(typeof body.x === "string" ? body.x : "");
  if (!h) return bad("Take the test first.");
  const id = postId(typeof body.url === "string" ? body.url : "");
  if (!id) return bad("Paste the link to your post (x.com/you/status/…).");

  const [pRaw, oldRaw] = (await kvMany([["GET", K.pending(h)], ["HGET", K.entries, h.toLowerCase()]])) as [string | null, string | null];
  if (!pRaw) return bad("Take the test first (results are kept for 3 days), then post it.");
  const p = JSON.parse(pRaw) as Pending;

  const ps = await post(id);
  if (!ps) return bad("Couldn't find that post. Is it public? Try again in a few seconds.", 404);
  if (ps.author.toLowerCase() !== h.toLowerCase()) return bad(`That post is by @${ps.author}, not @${h}. Post from your own account.`);
  if (!/montra\s*maxi|montramaxi|\$moan/i.test(ps.text)) return bad("That post doesn't look like your Montra Maxi result. Use the Post button, then paste that post's link.");
  if (ps.at && ps.at < EVENT_START) return bad("That post is older than the test. Post your new result.");

  // One wallet, one entry: the first handle to enter with a wallet keeps it.
  if (p.w) {
    const got = await kv<string | null>("SET", K.wallet(p.w), h.toLowerCase(), "NX");
    if (got !== "OK") {
      const owner = await kv<string | null>("GET", K.wallet(p.w));
      if (owner && owner !== h.toLowerCase()) return bad(`That wallet is already on the board as @${owner}. One wallet, one entry.`, 409);
    }
  }
  const old = oldRaw ? (JSON.parse(oldRaw) as Entry) : null;
  const at = Math.floor(Date.now() / 1000);
  const entry: Entry = { ...p, post: `https://x.com/${ps.author}/status/${id}`, at };
  const cmds: (string | number)[][] = [
    ["HSET", K.entries, h.toLowerCase(), JSON.stringify(entry)],
    ["ZADD", K.board, boardScore(p.r.s, at), h.toLowerCase()],
  ];
  if (old?.w && old.w !== p.w) cmds.push(["EVAL", "if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) end return 0", 1, K.wallet(old.w), h.toLowerCase()]);
  cmds.push(["ZREVRANK", K.board, h.toLowerCase()], ["ZCARD", K.board]);
  const out = (await kvMany(cmds))!;
  const rank = Number(out[out.length - 2]) + 1, total = Number(out[out.length - 1]);
  return NextResponse.json({ ok: true, rank, total, wallet: !!p.w }, { headers: { "Cache-Control": "private, no-store" } });
}
