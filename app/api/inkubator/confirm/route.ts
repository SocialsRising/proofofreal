// Locks a Crack Card spot: the pasted post must be by the applicant's own X account, tag us and be newer than their
// scan. If two people claim the same account, it must also carry the applicant's private code. The post is read through public lookups, so it has to stay public.
import { commit, contested, learn, load, view } from "../../../inkubator/_lib/apply";
import { APPLY_CLOSES, X_TAG } from "../../../inkubator/_lib/config";
import { bad, body, caller, isKey, limited, ok, sameOrigin, str } from "../../../inkubator/_lib/guard";
import { K, count, kv, storeOn, take } from "../../../inkubator/_lib/store";
import { checkPost, cleanHandle, post, postId, postTime } from "../../../inkubator/_lib/x";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function POST(req: Request) {
  if (!sameOrigin(req)) return bad("Apply from the Inkubator page.", 403);
  if (!storeOn()) return bad("Applications aren't open yet.", 503);
  const b = await body(req), key = str(b?.key), handle = cleanHandle(str(b?.x));
  if (!isKey(key) || !handle) return bad("Scan your handle first.");
  const id = postId(str(b?.url));
  if (!id) return bad("Paste the link to your post. It looks like x.com/you/status/123.");
  try {
    if (await limited(req, "confirm", 30)) return bad("Too many tries. Wait ten minutes and try again.", 429);
    const got = await load(key, handle);
    if (!got) return bad("Your scan expired after 3 days. Scan again, then post.", 410);
    if (got.in) return ok({ app: await view(got.app, true, caller(req)) });
    const a = got.app;
    if (!a.w) return bad("Add your Ink wallet first, so we know where your card goes.");
    if (postTime(id) >= APPLY_CLOSES) return bad("That post was made after applications closed.", 403);
    const p = await post(id);
    if (!p) return bad("We can't see that post yet. Make sure it's public, then try again in a few seconds.", 404);
    const wrong = checkPost(p, id, { handle: a.h, code: (await contested(a, caller(req))) ? a.code : "", since: a.at, tag: X_TAG });
    if (wrong) return bad(wrong);
    if (!(await take(K.post(id), a.h.toLowerCase()))) return bad("That post was already used for another application.", 409);
    learn(a, p.who);
    a.post = `https://x.com/${a.h}/status/${id}`;
    a.upd = Date.now();
    const c = await commit(a);
    if ("error" in c) return bad(c.error, 409);
    await kv("DEL", K.pending(key));
    if (c.first) await count("applied");
    return ok({ app: await view(a, true, caller(req)) });
  } catch (e) {
    console.error("inkubator confirm", (e as Error).message);
    return bad("Something broke on our side. Try again in a minute.", 500);
  }
}
