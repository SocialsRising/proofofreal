// An applicant hands in a quest. Comments and quotes are checked and get their points right away; posts wait for the team's review.
// Needs the key kept in their browser and an application that's already in, so the X account is proven to be theirs.
import { load, view } from "../../../inkubator/_lib/apply";
import { quests } from "../../../inkubator/_lib/board";
import { bad, body, caller, isKey, limited, ok, sameOrigin, str } from "../../../inkubator/_lib/guard";
import { checkQuest, type Claim, type Review } from "../../../inkubator/_lib/quest";
import { K, count, kv, kvMany, storeOn, take } from "../../../inkubator/_lib/store";
import { cleanHandle, post, postId, postTime } from "../../../inkubator/_lib/x";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function POST(req: Request) {
  if (!sameOrigin(req) || !storeOn()) return bad("Not available.", 403);
  const b = await body(req), key = str(b?.key), handle = cleanHandle(str(b?.x)), qid = str(b?.id);
  if (!isKey(key) || !handle) return bad("Send your application first.");
  const id = postId(str(b?.url));
  if (!id) return bad("Paste the link to your post. It looks like x.com/you/status/123.");
  try {
    if (await limited(req, "quest", 40)) return bad("Too many tries. Wait ten minutes and try again.", 429);
    const got = await load(key, handle);
    if (!got?.in) return bad("Send your application first, then your quests count.", 403);
    const q = (await quests()).find((x) => x.id === qid);
    if (!q || q.ends <= Date.now()) return bad("That quest has ended.", 410);
    const a = got.app, h = a.h.toLowerCase(), raw = await kv<string | null>("HGET", K.claims(h), q.id), old = raw ? (JSON.parse(raw) as Claim) : null;
    if (old?.s === "ok") return bad("You already earned points for this quest.", 409);
    const p = await post(id);
    if (!p) return bad("We can't see that post yet. Make sure it's public, then try again in a few seconds.", 404);
    const wrong = checkQuest(q, postId(q.url), p, a.h, postTime(id));
    if (wrong) return bad(wrong);
    if (!(await take(K.post(id), `${h}|${q.id}`))) return bad("That post was already used. Make a new one for this quest.", 409);
    const url = `https://x.com/${a.h}/status/${id}`, now = Date.now(), sure = q.kind === "comment" ? p.to !== null : q.kind === "quote" && p.quotes !== null;
    const claim: Claim = { s: sure ? "ok" : "wait", pts: sure ? q.points : 0, url, at: now };
    const review: Review = { h: a.h, q: q.id, title: q.title, max: q.points, url, text: [...new Set(p.text.split("\n").map((l) => l.trim()).filter(Boolean))].slice(0, 12).join("\n").slice(0, 500), at: now, score: a.total };
    await kvMany([["HSET", K.claims(h), q.id, JSON.stringify(claim)], sure ? ["HDEL", K.reviews, `${h}|${q.id}`] : ["HSET", K.reviews, `${h}|${q.id}`, JSON.stringify(review)]]);
    if (!old) await count("quest");
    return ok({ app: await view(a, true, caller(req)) });
  } catch (e) {
    console.error("inkubator quest", (e as Error).message);
    return bad("Something broke on our side. Try again in a minute.", 500);
  }
}
