// The public leaderboard and open quests: X names, pictures and points only.
import { board } from "../../../inkubator/_lib/board";
import { bad, ok } from "../../../inkubator/_lib/guard";
import { storeOn } from "../../../inkubator/_lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  if (!storeOn()) return ok({ quests: [], top: [], of: 0 });
  try { return Response.json(await board(), { headers: { "Cache-Control": "public, max-age=10, s-maxage=20, stale-while-revalidate=60" } }); }
  catch { return bad("The leaderboard didn't load. Try again in a minute.", 503); }
}
