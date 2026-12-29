// Picks an application back up after a page reload. Needs the key kept in the applicant's browser.
import { load, view } from "../../../inkubator/_lib/apply";
import { bad, body, caller, isKey, limited, ok, sameOrigin, str } from "../../../inkubator/_lib/guard";
import { storeOn } from "../../../inkubator/_lib/store";
import { cleanHandle } from "../../../inkubator/_lib/x";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return bad("Not available.", 403);
  if (!storeOn()) return ok({ app: null });
  const b = await body(req), key = str(b?.key), handle = cleanHandle(str(b?.x));
  if (!isKey(key) || !handle) return ok({ app: null });
  try {
    if (await limited(req, "status", 60)) return bad("Too many tries. Wait ten minutes and try again.", 429);
    const got = await load(key, handle);
    return ok({ app: got ? await view(got.app, got.in, caller(req)) : null });
  } catch { return bad("Couldn't load your application. Reload in a minute.", 503); }
}
