// The daily raid: once a day, one ping to the opt-in Raiders role with every X post queued with /raid since the last raid.
// Called by Vercel Cron (vercel.json) at 17:00 UTC; Vercel sends Authorization: Bearer CRON_SECRET by itself.
import { NextResponse } from "next/server";
import { RAID_DIGEST, RAID_PREFIX, RAID_ROLE, RAID_TOPICS, authorized, discord, env, findRaidChannel, guildId, guildRoles, kv, roleByName, today, type Channel } from "../_discord";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Msg = { content: string; timestamp: string; author: { id: string } };

export async function GET(req: Request) {
  if (!authorized(req)) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  const [roles, channels] = await Promise.all([guildRoles(), discord<Channel[]>(`/guilds/${await guildId()}/channels`)]);
  const role = roleByName(roles, RAID_ROLE), ch = findRaidChannel(channels);
  if (!role || !ch) return NextResponse.json({ error: `Missing role "${RAID_ROLE}" or a raid channel. Run the setup.` }, { status: 409 });
  const msgs = (await discord<Msg[]>(`/channels/${ch.id}/messages?limit=100`)).filter((m) => m.author.id === env.appId);
  const digests = msgs.filter((m) => m.content.includes(RAID_DIGEST)).map((m) => Date.parse(m.timestamp));
  const lastDigest = Math.max(0, ...digests);
  // One raid ping per day, even if the schedule fires twice.
  if (lastDigest && today(new Date(lastDigest)) === today()) return NextResponse.json({ skipped: "already sent today" });
  const since = Math.max(lastDigest, Date.now() - 2 * 86_400_000);
  const seen = new Set<string>();
  const posts = msgs.filter((m) => m.content.startsWith(RAID_PREFIX) && Date.parse(m.timestamp) > since).reverse()
    .map((m) => ({ by: m.content.match(/<@(\d+)>/)?.[1], url: m.content.match(/https:\/\/x\.com\/\S+/)?.[0] }))
    .filter((p): p is { by: string | undefined; url: string } => !!p.url && !seen.has(p.url) && !!seen.add(p.url)).slice(0, 15);
  if (!posts.length) return NextResponse.json({ skipped: "nothing queued" });
  if (env.kvUrl && (await kv("SET", `raid:${today()}`, "1", "NX", "EX", 172800).catch(() => "OK")) === null) return NextResponse.json({ skipped: "already sent today" });
  const content = [
    `<@&${role.id}> ${RAID_DIGEST} · ${posts.length} post${posts.length === 1 ? "" : "s"} about ${RAID_TOPICS}`,
    "Like, repost, reply and quote each one 👇 Add your own take: original replies reach further than copy-paste.",
    ...posts.map((p, k) => `${k + 1}. ${p.url}${p.by ? ` · by <@${p.by}>` : ""}`),
    "-# Queue tomorrow's with /raid (1 per member every 24h). Not a Raider yet? Tap below.",
  ].join("\n");
  await discord(`/channels/${ch.id}/messages`, { method: "POST", body: JSON.stringify({
    content, flags: 4, // no link previews: keeps the list compact
    allowed_mentions: { roles: [role.id], users: [] },
    components: [{ type: 1, components: [{ type: 2, style: 1, label: "⚔️ Join / leave Raiders", custom_id: "raids:toggle" }] }],
  }) });
  return NextResponse.json({ sent: posts.length, channel: ch.name });
}

export const POST = GET;
