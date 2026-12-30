// The public picture of a card its owner chose to share. X and chat apps load this for link previews.
import { drawCard } from "../../../../inkubator/_lib/draw";
import { cleanHandle } from "../../../../inkubator/_lib/launch";
import { sharedCard } from "../../../../inkubator/_lib/shared";
import { storeOn } from "../../../../inkubator/_lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function GET(_: Request, { params }: { params: Promise<{ handle: string }> }) {
  const h = cleanHandle((await params).handle), none = (s: number) => new Response("No card here.", { status: s, headers: { "Cache-Control": "no-store" } });
  if (!h || !storeOn()) return none(404);
  try {
    const c = await sharedCard(h);
    if (!c) return none(404);
    const img = await drawCard(c, 1);
    return new Response(await img.arrayBuffer(), { headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=60, s-maxage=300" } });
  } catch { return none(503); }
}
