// Team only: add and end quests, and review posts. Send the team key as "Authorization: Bearer <key>".
import { randomBytes } from "node:crypto";
import { place, quests, recount, reviews } from "../../../inkubator/_lib/board";
import { APPLY_CLOSES } from "../../../inkubator/_lib/config";
import { bad, body, isTeam, limited, ok, str } from "../../../inkubator/_lib/guard";
import { cleanText } from "../../../inkubator/_lib/launch";
import { QUEST_TOP, VISION, type Claim, type Quest, type Review } from "../../../inkubator/_lib/quest";
import { K, kv, kvMany, storeOn } from "../../../inkubator/_lib/store";
import { postId } from "../../../inkubator/_lib/x";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function POST(req: Request) {
  if (!storeOn()) return bad("The store isn't connected.", 503);
  try {
    if (await limited(req, "team", 300)) return bad("Too many tries. Wait ten minutes.", 429);
    if (!isTeam(req)) return bad((await limited(req, "teamkey", 20)) ? "Too many tries. Wait ten minutes." : "Wrong key.", 401);
    const b = (await body(req)) ?? {}, now = Date.now(), act = str(b.do);
    if (act === "add") {
      const title = cleanText(str(b.title), 80), text = cleanText(str(b.text), 240), kind = b.kind === "comment" ? "comment" : "post", points = Number(b.points), hours = Number(b.hours), link = str(b.url), id = link ? postId(link) : null;
      if (title.length < 3) return bad("Give the quest a title.");
      if (kind === "comment" && !id) return bad("Add the link to the post people should comment on.");
      if (link && !id) return bad("That link doesn't look like an X post.");
      if (!Number.isInteger(points) || points < 1 || points > QUEST_TOP) return bad(`Points go from 1 to ${QUEST_TOP}.`);
      const ends = hours === 0 ? APPLY_CLOSES : now + hours * 3_600_000;
      if (!Number.isFinite(ends) || ends <= now || hours > 24 * 60) return bad("Pick when it ends.");
      const q: Quest = { id: randomBytes(5).toString("hex"), title, text, kind, points, url: id ? `https://x.com/i/status/${id}` : "", at: now, ends };
      await kv("HSET", K.quests, q.id, JSON.stringify(q));
    } else if (act === "end") {
      const q = (await quests()).find((x) => x.id === str(b.id));
      if (!q || q.id === VISION.id) return bad("That quest can't be ended here.", 404);
      await kv("HSET", K.quests, q.id, JSON.stringify({ ...q, ends: Math.min(q.ends, now) }));
    } else if (act === "review") {
      const h = str(b.h).toLowerCase(), qid = str(b.q), pts = Number(b.pts), raw = await kv<string | null>("HGET", K.reviews, `${h}|${qid}`), r = raw ? (JSON.parse(raw) as Review) : null;
      if (!r || r.url !== str(b.url)) return bad("That post was already reviewed or replaced. The list is refreshed.", 409);
      if (!Number.isInteger(pts) || pts < 0 || pts > r.max) return bad(`Points go from 0 to ${r.max}.`);
      const claim: Claim = { s: pts ? "ok" : "no", pts, url: r.url, at: now };
      await kvMany([["HSET", K.claims(h), qid, JSON.stringify(claim)], ["HDEL", K.reviews, `${h}|${qid}`]]);
      await place(h);
    } else if (act !== "state") return bad("Unknown action.");
    if (act === "state") await recount();
    return ok({ quests: await quests(), reviews: await reviews() });
  } catch (e) {
    console.error("inkubator team", (e as Error).message);
    return bad("The store didn't answer. Try again.", 503);
  }
}
