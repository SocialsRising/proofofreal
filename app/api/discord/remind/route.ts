// Daily regional reminder in #montra-daily, mentioning only the people who opted into that region's role.
// Called by Vercel Cron (vercel.json) at 00/08/16 UTC; Vercel sends Authorization: Bearer CRON_SECRET by itself.
import { NextResponse } from "next/server";
import { CHECKIN_CHANNEL, REGIONS, REMINDERS, SITE_MONTRA, authorized, discord, env, guildId, guildRoles, kv, roleByName, today, type Region } from "../_discord";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if (!authorized(req)) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  const region = new URL(req.url).searchParams.get("region") as Region;
  const r = REGIONS[region];
  if (!r) return NextResponse.json({ error: "region must be asia, europe or usa" }, { status: 400 });
  // One reminder per region per day, even if the schedule fires twice.
  const first = await kv("SET", `remind:${region}:${today()}`, "1", "NX", "EX", 172800).catch(() => "OK");
  if (first === null && env.kvUrl) return NextResponse.json({ skipped: "already sent today" });
  const [roles, channels] = await Promise.all([guildRoles(), discord<{ id: string; name: string; type: number }[]>(`/guilds/${await guildId()}/channels`)]);
  const role = roleByName(roles, r.role);
  const channel = channels.find((c) => c.type === 0 && c.name === CHECKIN_CHANNEL);
  if (!role || !channel) return NextResponse.json({ error: `Missing role "${r.role}" or channel #${CHECKIN_CHANNEL}. Run the setup.` }, { status: 409 });
  const day = Math.floor(Date.now() / 86_400_000);
  const content = [
    `${r.emoji} <@&${role.id}> **EARLY MONTRA DAILY CHECK-IN**`,
    REMINDERS[day % REMINDERS.length],
    "✅ Review your Montra wallet activity",
    "🔍 Explore ecosystem opportunities",
    "🎨 Create something useful for the community",
    "🤝 Connect with other builders",
    `Type \`/checkin\` to keep your streak, and \`/montra\` for your free Copilot: ${SITE_MONTRA}`,
    "-# Check-ins don't earn official Montra airdrop points. Turn reminders off with /region.",
  ].join("\n");
  await discord(`/channels/${channel.id}/messages`, { method: "POST", body: JSON.stringify({ content, allowed_mentions: { roles: [role.id] } }) });
  return NextResponse.json({ sent: region });
}

export const POST = GET;
