// Re-runnable setup: registers the one command, names the bot and checks its channel. Authorization: Bearer CRON_SECRET.
import { NextResponse } from "next/server";
import { authorized, discord, env, guildId, kv, type Channel } from "../_discord";
import { COMMAND, findGrowthChannel } from "../_habits";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NAME = "Growth Engine";
const tried = (p: Promise<unknown>) => p.then(() => "ok").catch((e: Error) => e.message.slice(0, 200));

export async function POST(req: Request) {
  if (!authorized(req)) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  try { return await setup(); } catch (e) { return NextResponse.json({ error: (e as Error).message.slice(0, 300) }, { status: 500 }); }
}

async function setup() {
  const gid = await guildId();
  // Replaces the whole list, so commands from before are removed.
  await discord(`/applications/${env.appId}/guilds/${gid}/commands`, { method: "PUT", body: JSON.stringify([{ name: COMMAND, description: "Check in on your habits and see the leaderboard" }]) });
  const me = await discord<{ username: string }>("/users/@me");
  const username = me.username === NAME ? "ok" : await tried(discord("/users/@me", { method: "PATCH", body: JSON.stringify({ username: NAME }) }));
  const nickname = await tried(discord(`/guilds/${gid}/members/@me`, { method: "PATCH", body: JSON.stringify({ nick: NAME }) }));
  const channels = await discord<Channel[]>(`/guilds/${gid}/channels`);
  const ch = findGrowthChannel(channels);
  // Showing "typing…" needs the same permission as posting, so it checks access without leaving a message.
  const post = ch ? await tried(discord(`/channels/${ch.id}/typing`, { method: "POST" })) : "no #personal-growth channel found";
  const store = env.kvUrl ? await tried(kv("PING")) : "not connected";
  return NextResponse.json({ ok: true, command: `/${COMMAND}`, username, nickname, channel: ch?.name ?? null, post, store });
}
