// The applicant's own Crack Card picture. Needs the key kept in their browser. With share: true it saves the public card
// instead, which is what lets their link show the picture on X.
import { load } from "../../../inkubator/_lib/apply";
import { isColor } from "../../../inkubator/_lib/cracks";
import { drawCard } from "../../../inkubator/_lib/draw";
import { bad, body, caller, isKey, limited, ok, sameOrigin, str } from "../../../inkubator/_lib/guard";
import { publish, shape } from "../../../inkubator/_lib/shared";
import { count, storeOn } from "../../../inkubator/_lib/store";
import { cleanHandle } from "../../../inkubator/_lib/x";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function POST(req: Request) {
  if (!sameOrigin(req) || !storeOn()) return bad("Not available.", 403);
  const b = await body(req), key = str(b?.key), handle = cleanHandle(str(b?.x)), share = b?.share === true, color = isColor(b?.color) ? b.color : "violet";
  if (!isKey(key) || !handle) return bad("Scan your handle first.");
  try {
    if (await limited(req, share ? "share" : "card", 40)) return bad("Too many tries. Wait ten minutes and try again.", 429);
    const got = await load(key, handle);
    if (!got) return bad("Your scan expired. Scan again.", 410);
    if (share) {
      const done = await publish(got.app, got.in, caller(req), color);
      if (done) await count("shared");
      return ok({ ok: done });
    }
    const img = await drawCard(shape(got.app, color), 2);
    return new Response(await img.arrayBuffer(), { headers: { "Content-Type": "image/png", "Cache-Control": "private, no-store" } });
  } catch (e) {
    console.error("inkubator card", (e as Error).message);
    return bad("We couldn't draw your card. Try again in a minute.", 500);
  }
}
