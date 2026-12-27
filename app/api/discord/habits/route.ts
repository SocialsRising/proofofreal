// The daily habit check-in post in #personal-growth, with this month's top five. Called by Vercel Cron (vercel.json) at
// 14:00 UTC (8 AM Central); Vercel sends Authorization: Bearer CRON_SECRET by itself. No role is pinged.
import { NextResponse } from "next/server";
import { authorized, discord, env, guildId, kv, type Channel } from "../_discord";
import { findGrowthChannel, habitButtons, habitDay, habitPost } from "../_habits";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if (!authorized(req)) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  if (!env.kvUrl) return NextResponse.json({ error: "Connect Upstash for Redis first." }, { status: 409 });
  const ch = findGrowthChannel(await discord<Channel[]>(`/guilds/${await guildId()}/channels`));
  if (!ch) return NextResponse.json({ error: "No #personal-growth channel found." }, { status: 409 });
  const content = await habitPost();
  // One post a day, even if the schedule fires twice.
  const once = `habit:post:${habitDay()}`;
  if ((await kv("SET", once, "1", "NX", "EX", 172_800)) === null) return NextResponse.json({ skipped: "already posted today" });
  try {
    await discord(`/channels/${ch.id}/messages`, { method: "POST", body: JSON.stringify({ content, flags: 4, allowed_mentions: { parse: [] }, components: habitButtons }) });
  } catch (e) {
    await kv("DEL", once).catch(() => null);
    return NextResponse.json({ error: (e as Error).message.slice(0, 200) }, { status: 502 });
  }
  return NextResponse.json({ sent: ch.name });
}

export const POST = GET;
