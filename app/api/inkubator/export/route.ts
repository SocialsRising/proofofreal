// Every confirmed Crack Pass application, or every coin with ?what=coins, as a CSV for the owner only. Send the key in a header:
// "Authorization: Bearer <INKUBATOR_SECRET, or CRON_SECRET>". Holds wallets, so it is never linked or cached.
import { createHash, timingSafeEqual } from "node:crypto";
import { HOLDINGS } from "../../../inkubator/_lib/config";
import { total } from "../../../inkubator/_lib/fees";
import { limited } from "../../../inkubator/_lib/guard";
import { BOOSTS } from "../../../inkubator/_lib/score";
import { K, kvMany, storeOn, type App, type Coin } from "../../../inkubator/_lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function authorized(req: Request) {
  const want = process.env.INKUBATOR_SECRET || process.env.CRON_SECRET || "";
  const got = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!want || !got) return false;
  const h = (s: string) => createHash("sha256").update(s).digest();
  return timingSafeEqual(h(got), h(want));
}
/** Quotes a cell, and stops spreadsheets from running text that starts like a formula. */
const cell = (v: string | number | null | undefined) => {
  let s = v == null ? "" : String(v).replace(/[\r\n]+/g, " ");
  if (typeof v === "string" && /^[=+\-@\t]/.test(s)) s = `'${s}`;
  return /[",]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const plain = (status: number, s: string) => new Response(s, { status, headers: { "Cache-Control": "no-store", "Content-Type": "text/plain; charset=utf-8" } });

const csv = (name: string, lines: string[]) => new Response(`\ufeff${lines.join("\n")}\n`, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${name}-${new Date().toISOString().slice(0, 10)}.csv"`, "Cache-Control": "no-store" } });

export async function POST(req: Request) {
  if (!storeOn()) return plain(503, "The store isn't connected.");
  try {
    if (await limited(req, "export", 20)) return plain(429, "Too many tries. Wait ten minutes.");
    if (!authorized(req)) return plain(401, "Wrong key.");
    if (new URL(req.url).searchParams.get("what") === "coins") {
      const [tokens, saved] = (await kvMany([["ZREVRANGE", K.coins, 0, -1], ["HGETALL", K.coin]])) as [string[], string[]];
      const by = new Map<string, Coin>();
      for (let i = 0; i < saved.length; i += 2) by.set(saved[i], JSON.parse(saved[i + 1]) as Coin);
      const rows = tokens.flatMap((t) => { const c = by.get(t); return c ? [[c.name, c.symbol, c.token, c.creator, c.ref ?? "", total(c.split) / 100, new Date(c.at * 1000).toISOString()].map(cell).join(",")] : []; });
      return csv("inkubator-coins", ["name,ticker,token,creator,referred_by,total_fee_percent,launched_utc", ...rows]);
    }
    const [order, all] = (await kvMany([["ZREVRANGE", K.board, 0, -1], ["HGETALL", K.apps]])) as [string[], string[]];
    const map = new Map<string, App>();
    for (let i = 0; i < all.length; i += 2) map.set(all[i], JSON.parse(all[i + 1]) as App);
    const head = ["rank", "handle", "name", "score", "x_points", "ethos_points", "ink_points", "holding_points", "post_points", "boost_points", "followers", "x_joined", "ethos", "wallet", "wallet_signed", "ink_txs", "active_since_days", ...HOLDINGS.flatMap((h) => [`${h.key}_usd`, ...(h.nft ? [`${h.key}_nfts`] : [])]), ...BOOSTS.flatMap((b) => [`${b.key}_wallet`, `${b.key}_check`]), "idea", "referred_by", "people_referred", "post", "applied_utc", "updated_utc"];
    const brought = new Map<string, number>();
    for (const a of map.values()) if (a.ref) brought.set(a.ref.toLowerCase(), (brought.get(a.ref.toLowerCase()) ?? 0) + 1);
    const lines = [head.join(",")];
    order.forEach((h, i) => {
      const a = map.get(h);
      if (!a) return;
      const held = new Map(a.hold.map((x) => [x.key, x]));
      lines.push([i + 1, a.h, a.name, a.total, a.parts.x, a.parts.ethos, a.parts.ink, a.parts.hold, a.parts.post, a.parts.boost, a.x.followers, a.x.created ? new Date(a.x.created).toISOString().slice(0, 10) : "", a.ethos, a.w, a.w ? (a.signed ? "yes" : "no") : "", a.ink?.txs, a.ink?.since,
        ...HOLDINGS.flatMap((x) => { const g = held.get(x.key); return [g?.usd ?? (g?.has ? "held, no price" : ""), ...(x.nft ? [g?.nfts ?? ""] : [])]; }),
        ...BOOSTS.flatMap((b) => [a.boosts[b.key]?.w ?? "", a.boosts[b.key]?.s ?? ""]), a.idea, a.ref ?? "", brought.get(h) ?? 0, a.post, new Date(a.at).toISOString(), new Date(a.upd).toISOString()].map(cell).join(","));
    });
    return csv("crack-pass", lines);
  } catch { return plain(503, "The store didn't answer. Try again."); }
}
