// Montra Maxi public board: the top 100 by latest reading (handle, name, PFP, score, tier, post, wallet). Everyone who
// takes the test is on it; a post link means they posted and claimed their airdrop spot.
import { NextResponse } from "next/server";
import { K, kvMany, storeOn, type Entry } from "../../../montramaxi/_lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export type BoardRow = { h: string; n: string; a: string; s: number; t: string; post: string; w: string };

export async function GET() {
  if (!storeOn()) return NextResponse.json({ enabled: false });
  try {
    const [top, total, tests] = (await kvMany([["ZREVRANGE", K.board, 0, 99], ["ZCARD", K.board], ["GET", K.tests]])) as [string[], number, string | null];
    const raw = top.length ? ((await kvMany([["HMGET", K.entries, ...top]]))![0] as (string | null)[]) : [];
    const rows: BoardRow[] = raw.flatMap((x) => {
      if (!x) return [];
      const e = JSON.parse(x) as Entry;
      return [{ h: e.r.h, n: e.r.n, a: e.r.a, s: e.r.s, t: e.r.t, post: e.post ?? "", w: e.w }];
    });
    return NextResponse.json({ enabled: true, rows, total: Number(total) || 0, tests: Number(tests) || 0 }, {
      headers: { "Cache-Control": "public, s-maxage=20, stale-while-revalidate=60" },
    });
  } catch {
    return NextResponse.json({ enabled: true, rows: [], total: 0, tests: 0, error: true });
  }
}
