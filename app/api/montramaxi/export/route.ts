// Montra Maxi airdrop list as CSV, for the team only: send "Authorization: Bearer <MONTRAMAXI_SECRET or CRON_SECRET>".
// The airdrop list: verified posters only (posting is how people claim), loudest first, with their rank on the whole
// board, the wallet they tested with, their bag sizes and their $EARLY airdrop weight (1x under 1M $EARLY, up to 5x at
// 30M; 0 with no wallet).
import { createHash, timingSafeEqual } from "node:crypto";
import { earlyDrop } from "../../../montramaxi/_lib/maxi";
import { K, kv, kvMany, storeOn, type Entry } from "../../../montramaxi/_lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function authorized(req: Request) {
  const want = process.env.MONTRAMAXI_SECRET || process.env.CRON_SECRET || "";
  const got = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!want || !got) return false;
  const a = createHash("sha256").update(got).digest(), b = createHash("sha256").update(want).digest();
  return timingSafeEqual(a, b);
}

const cell = (v: string | number) => {
  const s = String(v);
  return /^[=+\-@]/.test(s) ? `'${s}` : /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export async function POST(req: Request) {
  if (!authorized(req)) return new Response("Wrong key.", { status: 401 });
  if (!storeOn()) return new Response("The board store isn't connected.", { status: 503 });
  const [order, all] = (await kvMany([["ZREVRANGE", K.board, 0, -1], ["HGETALL", K.entries]])) as [string[], string[]];
  const map = new Map<string, Entry>();
  for (let i = 0; i < all.length; i += 2) map.set(all[i], JSON.parse(all[i + 1]) as Entry);
  const head = ["rank", "handle", "name", "db", "tier", "wallet", "moan", "montra", "early", "followers_self_reported", "post", "entered_utc", "early_airdrop_x"];
  const lines = [head.join(",")];
  order.forEach((h, i) => {
    const e = map.get(h);
    if (!e?.post) return;
    lines.push([i + 1, e.r.h, e.r.n, e.r.s, e.r.t, e.w, Math.floor(e.moan), Math.floor(e.montra), Math.floor(e.early), e.xs ? "yes" : "", e.post, new Date(e.at * 1000).toISOString(), e.w ? earlyDrop(e.early) : 0].map(cell).join(","));
  });
  return new Response(lines.join("\n") + "\n", {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="montra-maxi-entries-${new Date().toISOString().slice(0, 16).replace(":", "")}.csv"`, "Cache-Control": "no-store" },
  });
}

/** Team only, same key: wipe the board for a fresh start (entries, ranks, wallet locks, saved results, the test count and
    the "top X%" pool). Short share links already posted keep working. Pull the CSV first if you need it. */
export async function DELETE(req: Request) {
  if (!authorized(req)) return new Response("Wrong key.", { status: 401 });
  if (!storeOn()) return new Response("The board store isn't connected.", { status: 503 });
  const keys: string[] = [K.entries, K.board, K.tests, K.all];
  for (const match of ["mx:w:*", "mx:p:*"]) {
    let cursor = "0";
    do {
      const [next, found] = (await kv<[string, string[]]>("SCAN", cursor, "MATCH", match, "COUNT", 500))!;
      keys.push(...found);
      cursor = String(next);
    } while (cursor !== "0");
  }
  for (let i = 0; i < keys.length; i += 200) await kv("DEL", ...keys.slice(i, i + 200));
  return Response.json({ ok: true, deleted: keys.length }, { headers: { "Cache-Control": "no-store" } });
}
